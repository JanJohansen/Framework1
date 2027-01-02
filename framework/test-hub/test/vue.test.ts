import { afterEach, beforeEach, expect, test } from "bun:test";
import { connect, patchInPlace, type Client, type OwnedObject } from "@f1/sdk";
import { light, switchable } from "@f1/test-hub/types";
import { provideF1, useAccess, useF1 } from "@f1/sdk/vue";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { computed, defineComponent, h, nextTick, reactive, ref, type Component } from "vue";
import { expectError, settle } from "./helpers.ts";
import { startRelay, type Relay } from "./relay.ts";
import { loadSeparateSdk } from "./separate-sdk.ts";
import { createTestApp, textOf } from "./vue-renderer.ts";

const on = "hue/reading:outputs.on";

let hub: TestHub;
let relay: Relay;
let plugin: Client;
let page: Client;
let lamp: OwnedObject;

beforeEach(async () => {
  hub = await startTestHub();
  relay = await startRelay(hub.url);
  plugin = await hub.connect("hue");
  page = await connect({ url: relay.url, name: "page" });
  lamp = plugin.announce("reading", { type: ["light@1", "switchable@1"], name: "Reading lamp", outputs: { on: { value: false } } });
  await settle(plugin);
});

afterEach(async () => {
  page.close();
  await relay.stop();
  await hub.stop();
});

function mount(component: Component) {
  const { app, root } = createTestApp(component);
  provideF1(app, page);
  app.mount(root);
  return { text: () => textOf(root), unmount: () => app.unmount() };
}

/** Until everything that has been sent is on the screen. A query needs two rounds: the matches, and then their parts. */
async function settlePage() {
  await settle(plugin, page, page);
  await nextTick();
}

function createLampState() {
  return defineComponent({
    setup() {
      const value = useF1().subscribe("hue/reading:outputs.on.value");
      return () => h("p", `is ${value.data}`);
    },
  });
}

test("a component shows data that changes, and its subscription ends with it", async () => {
  const { text, unmount } = mount(createLampState());
  expect(text()).toBe("is undefined");
  await settlePage();
  expect(text()).toBe("is false");

  lamp.patch({ outputs: { on: { value: true } } });
  await settlePage();
  expect(text()).toBe("is true");
  expect(hub.subscriptions(`${on}.value`).clients).toBe(1);

  unmount();
  await settle(page);
  expect(hub.subscriptions(`${on}.value`).clients).toBe(0);
});

test("the patch of a query, applied to reactive objects of the program itself, draws again only what shows what has changed", async () => {
  const own = reactive<Record<string, { name?: string; outputs?: { on?: { value?: boolean } } }>>({});
  const drawn: string[] = [];
  const row = (id: string) => defineComponent({ setup: () => () => (drawn.push(id), h("p", `${own[id]?.name} ${own[id]?.outputs?.on?.value}`)) });
  plugin.announce("spot", { type: [switchable], name: "Spot", outputs: { on: { value: true } } });
  await settle(plugin);
  const [reading, spot] = [row("hue/reading"), row("hue/spot")];
  const { text } = mount({
    setup() {
      useF1().subscribe({ type: switchable }, ["outputs.on"]).onChange((patch) => patchInPlace(own, patch));
      return () => [h(reading), h(spot)];
    },
  });
  await settlePage();
  expect(text()).toBe("Reading lamp falseSpot true");
  drawn.length = 0;
  lamp.patch({ outputs: { on: { value: true } } });
  await settlePage();
  expect(text()).toBe("Reading lamp trueSpot true");
  expect(drawn).toEqual(["hue/reading"]);
});

test("a component can compute from a query, and follows objects that come and go", async () => {
  const { text } = mount({
    setup() {
      const lamps = useF1().subscribe({ type: switchable }, ["outputs.on"]);
      const numberOn = computed(() => Object.values(lamps.data).filter((found) => found.outputs.on?.value).length);
      return () => h("p", `${numberOn.value} of ${Object.keys(lamps.data).length}`);
    },
  });
  expect(text()).toBe("0 of 0");
  await settlePage();
  expect(text()).toBe("0 of 1");
  const spot = plugin.announce("spot", { type: [light, switchable], outputs: { on: { value: true } } });
  await settlePage();
  expect(text()).toBe("1 of 2");
  spot.remove();
  await settlePage();
  expect(text()).toBe("0 of 1");
});

test("nothing is sent when a component is replaced by another that shows the same", async () => {
  const shown = ref("first");
  const [First, Second] = [createLampState(), createLampState()];
  const { text } = mount({ setup: () => () => (shown.value === "first" ? h(First) : h(Second)) });
  await settlePage();
  relay.takeSent();
  shown.value = "second";
  await settlePage();
  expect(text()).toBe("is false");
  expect(relay.takeSent()).toEqual([]);
});

test("what a component starts later, or in a scope inside its own, ends with it too", async () => {
  let start = () => {};
  const { unmount } = mount({
    setup() {
      const f1 = useF1();
      start = () => {
        f1.subscribe(on);
        f1.scope().subscribe("hue/reading");
      };
      return () => h("p");
    },
  });
  start();
  await settle(page);
  expect(hub.subscriptions(on).clients).toBe(1);
  expect(hub.subscriptions("hue/reading").clients).toBe(1);
  unmount();
  await settle(page);
  expect(hub.subscriptions(on).clients).toBe(0);
  expect(hub.subscriptions("hue/reading").clients).toBe(0);
  expect(start).toThrow("closed");
});

test("a component knows which client the page is", () => {
  const { text } = mount(defineComponent(() => {
    const f1 = useF1();
    return () => f1.name;
  }));
  expect(text()).toBe("page");
});

test("useF1 has the rest of the interface too", async () => {
  let f1: Client | undefined;
  mount({
    setup() {
      f1 = useF1();
      return () => h("p");
    },
  });
  expect(await f1!.get(`${on}.value`)).toBe(false);
  await expectError(f1!.subscribe("IDX/?").ready, "invalid");
  await expectError(f1!.call("hue/reading:calls.blink"), "not-found");
  const subscription = f1!.subscribe(on);
  await subscription.ready;
  subscription.cancel();
  await settle(page);
  expect(hub.subscriptions(on).clients).toBe(0);
});

test("useF1 says clearly when it is called in the wrong place, or before the page is connected", () => {
  expect(() => useF1()).toThrow("directly in setup");
  let error: unknown;
  const { app, root } = createTestApp({
    setup() {
      useF1();
      return () => h("p");
    },
  });
  app.config.errorHandler = (reason) => (error = reason);
  app.config.warnHandler = () => {};
  app.mount(root);
  expect(String(error)).toContain("provideF1");
});

test("a program that does not use Vue does not load it", async () => {
  const bundle = async (specifier: string) => {
    const { outputs } = await Bun.build({ entrypoints: [Bun.fileURLToPath(import.meta.resolve(specifier))], external: ["vue"] });
    return outputs[0]!.text();
  };
  expect(await bundle("@f1/sdk/vue")).toContain('from "vue"');
  expect(await bundle("@f1/sdk")).not.toContain('"vue"');
});

test("a component can show whether there is a connection", async () => {
  const { text } = mount(
    defineComponent({
      setup() {
        const f1 = useF1();
        return () => h("p", f1.connection);
      },
    }),
  );
  expect(text()).toBe("connected");
  relay.holdBack();
  while (page.connection === "connected") await Bun.sleep(1);
  await nextTick();
  expect(text()).toBe("connecting");
});

test("two plugins with a copy of the SDK each share the connection of the page", async () => {
  const copies = await Promise.all([loadSeparateSdk(), loadSeparateSdk()]);
  expect(copies[0].useF1).not.toBe(copies[1].useF1);
  const shown = ref([true, true]);
  const plugins = copies.map((sdk) =>
    defineComponent({
      setup() {
        const f1 = sdk.useF1();
        const value = f1.subscribe("hue/reading:outputs.on.value");
        return () => h("p", `is ${value.data}, ${f1.connection}. `);
      },
    }),
  );
  const { text } = mount(() => plugins.filter((_plugin, index) => shown.value[index]).map((plugin) => h(plugin)));
  await settlePage();
  expect(text()).toBe("is false, connected. is false, connected. ");
  expect(hub.subscriptions(`${on}.value`).clients).toBe(1);

  shown.value = [false, true];
  await settlePage();
  expect(hub.subscriptions(`${on}.value`).clients).toBe(1);
  lamp.patch({ outputs: { on: { value: true } } });
  await settlePage();
  expect(text()).toBe("is true, connected. ");

  shown.value = [false, false];
  await settlePage();
  expect(hub.subscriptions(`${on}.value`).clients).toBe(0);
});

test("a page knows what its role allows and why not, and follows a change to the rules", async () => {
  const administrator = await hub.connectAdministrator();
  await administrator.call("client/page:calls.setRole", { role: "role/guest" });
  lamp.patch({ tags: { room: ["attic"] } });
  await administrator.call("role/guest:calls.change", { tagRules: [{ tag: "room", value: "attic", level: "read" }] });
  const { text } = mount(defineComponent({
    setup() {
      const f1 = useF1();
      const access = useAccess(f1);
      const found = f1.subscribe("hue/reading");
      return () => h("p", `${access.isKnown} ${access.allows(found.data as never, "read")} ${access.allows(found.data as never, "use")} ${access.whyNotUsed(found.data as never)}`);
    },
  }));
  expect(text()).toBe("false false false undefined");
  // The role is asked for when it is known which it is.
  await settlePage();
  await settlePage();
  expect(text()).toBe("true true false The role Guest may not use it, because of the tag “room” with the value “attic”");
  await administrator.call("role/guest:calls.change", { tagRules: [] });
  await settlePage();
  expect(text()).toBe("true true true undefined");
  await administrator.call("role/guest:calls.change", { typeRules: [{ type: "light", level: "none" }] });
  await settlePage();
  expect(text()).toBe("true false false undefined");
});
