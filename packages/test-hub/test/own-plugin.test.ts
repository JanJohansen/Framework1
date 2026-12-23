import { afterEach, beforeEach, expect, test } from "bun:test";
import { connect, type Client, type F1Error, type ObjectPatch } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";
import { startRelay } from "./relay.ts";

let hub: TestHub;
let plugin: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startTestHub({ plugins: ["hue", "sonos"] });
  plugin = await hub.connect("hue");
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  await hub.stop();
});

/** What F1 itself has set. */
const untouched = {
  error: { value: [], ts: expect.any(Number) },
  disabled: { value: false, ts: expect.any(Number) },
  server: { value: false, ts: expect.any(Number) },
};

async function until(condition: () => boolean): Promise<void> {
  while (!condition()) await Bun.sleep(1);
}

test("a plugin can set the outputs of its own plugin object, which F1 still owns", async () => {
  const error = browser.subscribe("plugin/hue:outputs.error.value");
  await error.ready;
  plugin.plugin.patch({ outputs: { error: { value: ["No answer from 10.0.0.5"] }, bridges: { value: 2 } } });
  await settle(plugin, browser);
  expect(error.data).toEqual(["No answer from 10.0.0.5"]);
  expect(await browser.get("plugin/hue")).toMatchObject({ type: ["plugin@1"], owner: "f1", online: true, outputs: { bridges: { value: 2 } } });

  plugin.plugin.patch({ outputs: { error: { value: [] }, bridges: null } });
  await settle(plugin);
  expect((await browser.get("plugin/hue")).outputs).toEqual(untouched);
});

test("a plugin can set nothing on the object of another plugin", async () => {
  const outputs = { error: { value: ["Broken"] } };
  await expectError(plugin.patch("plugin/sonos", { outputs }), "not-allowed");
  await expectError(browser.patch("plugin/hue", { outputs }), "not-allowed");
  expect(await browser.get("plugin/sonos:outputs.error.value")).toEqual([]);
});

test("a plugin can change nothing but the outputs of its own object", async () => {
  await expectError(plugin.patch("plugin/hue", null), "not-allowed");
  const refused: ObjectPatch[] = [{ name: "Mine" }, { type: ["lamp@1"] }, { outputs: {}, tags: { room: ["Hall"] } }];
  for (const changes of refused) await expectError(plugin.patch("plugin/hue", changes), "not-allowed");
  // Nobody could be asked for the value, since the object belongs to F1.
  await expectError(plugin.patch("plugin/hue", { outputs: { power: { onDemand: true } } }), "invalid");
  expect(await browser.get("plugin/hue")).toMatchObject({ name: "hue", type: ["plugin@1"] });
});

test("where the UI of a plugin is, and whether it is disabled, is decided by F1 alone", async () => {
  for (const ui of [{ value: "/plugins/hue/mine.js" }, { value: undefined }, null]) await expectError(plugin.patch("plugin/hue", { outputs: { ui } }), "not-allowed");
  for (const disabled of [{ value: true }, null]) await expectError(plugin.patch("plugin/hue", { outputs: { disabled } }), "not-allowed");
  // This would remove all of them.
  await expectError(plugin.patch("plugin/hue", { outputs: null } as unknown as ObjectPatch), "not-allowed");
  expect((await browser.get("plugin/hue")).outputs).toEqual(untouched);
});

test("a program that is not an installed plugin is told that it has no plugin object", async () => {
  const errors: F1Error[] = [];
  browser.onError((error) => errors.push(error));
  browser.plugin.patch({ outputs: { error: { value: ["Broken"] } } });
  await settle(browser);
  expect(errors.map(({ code }) => code)).toEqual(["not-found"]);
});

test("what a plugin says about itself without a connection is sent when the connection is back", async () => {
  const relay = await startRelay(hub.url);
  const sonos = await connect({ url: relay.url, name: "sonos" });
  sonos.plugin.patch({ outputs: { speakers: { value: 4 } } });
  await settle(sonos);
  const speakers = await browser.get("plugin/sonos:outputs.speakers");

  relay.holdBack();
  await until(() => sonos.connection === "connecting");
  sonos.plugin.patch({ outputs: { error: { value: ["No answer from the kitchen"] } } });
  relay.leadTo(hub.url);
  await until(() => sonos.connection === "connected");
  await settle(sonos);
  expect(await browser.get("plugin/sonos:outputs.error.value")).toEqual(["No answer from the kitchen"]);
  // It has not changed, so nobody sees that it was sent again.
  expect(await browser.get("plugin/sonos:outputs.speakers")).toEqual(speakers);

  sonos.close();
  await relay.stop();
});
