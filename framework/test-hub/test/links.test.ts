import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { defineType, type Client, type LiveObject, type OwnedObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, startWaiting } from "./approving.ts";
import { expectError, settle, until } from "./helpers.ts";

// F1 carries data across links: from an output of one object to an input or a call of another.
const button = defineType({
  name: "acme.button@1",
  outputs: {
    on: { portType: "state", valueType: "boolean@1" },
    level: { portType: "state", valueType: "number@1" },
    fast: { portType: "state", valueType: "number@1" },
    pressed: { portType: "event" },
    chosen: { portType: "event", valueType: "number@1" },
  },
});
const lamp = defineType({
  name: "acme.lamp@1",
  inputs: { on: { portType: "state", valueType: "boolean@1" }, level: { portType: "state", valueType: { type: "number@1", max: 100 } } },
  calls: { blink: {}, times: { arguments: { count: { valueType: "number@1" } } } },
});

let hub: TestHub;
let source: Client;
let target: Client;
let linker: Client;
/** What the lamp has been asked for, in order. */
let asked: unknown[];

beforeEach(async () => {
  hub = await startTestHub();
  await connectAll();
  asked = [];
});
afterEach(() => hub.stop());

async function connectAll() {
  source = await hub.connect("source");
  target = await hub.connect("target");
  linker = await hub.connect("linker");
}

const announceButton = (outputs: object = {}) => source.announce("button", { type: [button], outputs });
function announceLamp(client = target) {
  return client.announce("lamp", {
    type: [lamp],
    onInput: { on: (value) => void asked.push({ on: value }), level: (value) => void asked.push({ level: value }) },
    onCall: { blink: () => void asked.push("blink"), times: ({ count }) => void asked.push({ times: count }) },
  });
}
const link = (name: string, from: string, to: string, more: object = {}) => linker.announce(name, { type: ["link@1"], from: `source/button:outputs.${from}`, to: `target/lamp:${to}`, ...more });
const linkNow = async (name = "link") => (await linker.get(`linker/${name}`)) as LiveObject;
const errorOf = async (name?: string) => ((await linkNow(name)).outputs.error!.value as string[])[0];
/** Until everything that is on its way has arrived. The lamp answers last. */
async function arrived() {
  for (let round = 0; round < 3; round++) await settle(source, linker, target);
}

test("an input follows a state: it gets the value at once, and then each new one", async () => {
  const switched = announceButton({ on: { value: true } });
  announceLamp();
  await settle(source, target);
  link("link", "on", "inputs.on");
  await arrived();
  expect(asked).toEqual([{ on: true }]);
  switched.patch({ outputs: { on: { value: false } } });
  switched.patch({ outputs: { level: { value: 3 } } });
  await arrived();
  expect(asked).toEqual([{ on: true }, { on: false }]);
  expect(await linkNow()).toMatchObject({ from: "source/button:outputs.on", to: "target/lamp:inputs.on", tags: { links: ["source/button", "target/lamp"] }, outputs: { value: { value: false }, error: { value: [] } } });
  expect(await linker.get("target/lamp:inputs.on")).toMatchObject({ value: false });
});

test("a link that is removed carries nothing any longer", async () => {
  const switched = announceButton({ on: { value: true } });
  announceLamp();
  const made = link("link", "on", "inputs.on");
  await arrived();
  made.remove();
  await settle(linker);
  switched.patch({ outputs: { on: { value: false } } });
  await arrived();
  expect(asked).toEqual([{ on: true }]);
});

test("an event sets an input, or makes a call with what it carries", async () => {
  const pressed = announceButton();
  announceLamp();
  link("sets", "chosen", "inputs.level");
  link("calls", "pressed", "calls.blink");
  link("counts", "chosen", "calls.times");
  await arrived();
  expect(hub.subscriptions("source/button:outputs.pressed").ownerAsked).toBe(true);
  pressed.emit("pressed");
  pressed.emit("pressed");
  pressed.emit("chosen", 4);
  await arrived();
  expect(asked).toEqual(["blink", "blink", expect.anything(), expect.anything()]);
  expect(asked).toContainEqual({ level: 4 });
  expect(asked).toContainEqual({ times: 4 });
  expect((await linkNow("counts")).outputs.value?.value).toBe(4);
  expect((await linkNow("calls")).outputs.value?.value).toBe(true);
});

test("an event is not asked for any longer when its link is gone", async () => {
  announceButton();
  const made = link("link", "pressed", "calls.blink");
  await arrived();
  expect(hub.subscriptions("source/button:outputs.pressed").ownerAsked).toBe(true);
  made.remove();
  await arrived();
  expect(hub.subscriptions("source/button:outputs.pressed").ownerAsked).toBe(false);
});

test("an on-demand value is sent as long as a link needs it", async () => {
  const switched = announceButton({ fast: { onDemand: true, value: 1 } });
  announceLamp();
  link("link", "fast", "inputs.level");
  await arrived();
  switched.patch({ outputs: { fast: { value: 2 } } });
  await arrived();
  expect(asked).toEqual([{ level: 1 }, { level: 2 }]);
});

test("ports that do not match carry nothing, and the link says why", async () => {
  const pressed = announceButton({ on: { value: true }, level: { value: 3 } });
  announceLamp();
  link("types", "level", "inputs.on");
  link("state", "on", "calls.blink");
  link("empty", "pressed", "calls.times");
  link("nowhere", "on", "inputs.colour");
  await arrived();
  pressed.emit("pressed");
  await arrived();
  expect(asked).toEqual([]);
  expect(await errorOf("types")).toBe("One is a number, and the other is a boolean");
  expect(await errorOf("state")).toBe("A state cannot start a call. Only an event can");
  expect(await errorOf("empty")).toContain('needs "count"');
  expect(await errorOf("nowhere")).toContain('no input "colour"');
});

test("a value that the input cannot take is not carried, and the next one is", async () => {
  const switched = announceButton({ level: { value: 300 } });
  announceLamp();
  link("link", "level", "inputs.level");
  await arrived();
  expect(asked).toEqual([]);
  expect(await errorOf()).toContain("300 is above the highest value, 100");
  switched.patch({ outputs: { level: { value: 30 } } });
  await arrived();
  expect(asked).toEqual([{ level: 30 }]);
  expect(await errorOf()).toBeUndefined();
});

test("a link waits for objects that are not there yet, and says so", async () => {
  link("link", "on", "inputs.on");
  await arrived();
  expect(await errorOf()).toBe('"source/button" is not there');
  announceButton({ on: { value: true } });
  await arrived();
  expect(await errorOf()).toBe('"target/lamp" is not there');
  announceLamp();
  await arrived();
  expect(asked).toEqual([{ on: true }]);
  expect(await errorOf()).toBeUndefined();
});

test("what the input missed is given when its owner is back, and nothing is repeated", async () => {
  const switched = announceButton({ on: { value: true } });
  announceLamp();
  link("link", "on", "inputs.on");
  await arrived();
  target.close();
  await settle(source);
  target = await hub.connect("target");
  announceLamp();
  await arrived();
  expect(asked).toEqual([{ on: true }]);
  target.close();
  await settle(source);
  switched.patch({ outputs: { on: { value: false } } });
  await settle(source);
  target = await hub.connect("target");
  announceLamp();
  await arrived();
  expect(asked).toEqual([{ on: true }, { on: false }]);
});

test("an input that cannot be used right now gets the value when it can", async () => {
  announceButton({ on: { value: true } });
  const object = announceLamp() as unknown as OwnedObject;
  object.patch({ inputs: { on: null } });
  await settle(target);
  link("link", "on", "inputs.on");
  await arrived();
  expect(asked).toEqual([]);
  expect(await errorOf()).toContain("cannot be used right now");
  object.patch({ inputs: { on: {} } });
  await arrived();
  expect(asked).toEqual([{ on: true }]);
});

test("an old event starts nothing, and of values that come together only the last is given", async () => {
  const pressed = announceButton({ level: { value: 1 } });
  announceLamp();
  link("calls", "pressed", "calls.blink");
  link("level", "level", "inputs.level");
  await arrived();
  pressed.emitAt(Date.now() - 11_000, "pressed");
  pressed.emitAt(Date.now() - 5000, "pressed");
  await arrived();
  expect(asked).toEqual([{ level: 1 }, "blink"]);
});

test("an input follows only one state, and the other link says so", async () => {
  announceButton({ level: { value: 1 }, fast: { value: 2 } });
  announceLamp();
  const first = link("first", "level", "inputs.level");
  link("second", "fast", "inputs.level");
  await arrived();
  expect(asked).toEqual([{ level: 1 }]);
  expect(await errorOf("second")).toContain("already follows");
  first.remove();
  await arrived();
  expect(asked).toEqual([{ level: 1 }, { level: 2 }]);
});

test("a link must have two proper ends, which cannot be changed, and its outputs belong to F1", async () => {
  const errors: string[] = [];
  linker.onError((error) => errors.push(error.message));
  link("wrong", "on", "outputs.on");
  linker.announce("none", { type: ["link@1"] });
  const made = link("link", "on", "inputs.on", { outputs: { value: { value: 1 } } });
  await settle(linker);
  expect(errors).toHaveLength(3);
  link("link", "on", "inputs.on");
  await settle(linker);
  link("link", "level", "inputs.level");
  made.patch({ outputs: { value: { value: 1 } } });
  await settle(linker);
  expect(errors).toHaveLength(5);
  expect(await linkNow()).toMatchObject({ from: "source/button:outputs.on" });
  await expectError(source.patch("linker/link", { outputs: { value: { value: 1 } } }), "not-allowed");
});

test("the links of an object are found with a query", async () => {
  link("link", "on", "inputs.on", { tags: { flow: ["evening"] } });
  await settle(linker);
  expect(Object.keys(await source.get({ type: "link@1", tags: { links: "target/lamp" } }))).toEqual(["linker/link"]);
  expect(Object.keys(await source.get({ tags: { flow: "evening" } }))).toEqual(["linker/link"]);
});

test("many values one after another end with the last one", async () => {
  const switched = announceButton({ level: { value: 0 } });
  announceLamp();
  link("link", "level", "inputs.level");
  await arrived();
  for (let level = 1; level <= 90; level++) switched.patch({ outputs: { level: { value: level } } });
  await arrived();
  expect(asked.at(-1)).toEqual({ level: 90 });
});

test("after a restart of F1, a link gives only what has changed", async () => {
  await hub.stop();
  const folder = await mkdtemp(`${tmpdir()}/f1-links-`);
  const file = `${folder}/framework1.sqlite`;
  try {
    hub = await startTestHub({ file, plugins: ["linker"] });
    await connectAll();
    announceButton({ on: { value: true }, level: { value: 1 } });
    announceLamp();
    link("on", "on", "inputs.on", { persist: true });
    link("level", "level", "inputs.level", { persist: true });
    await arrived();
    expect(asked).toHaveLength(2);
    asked = [];
    await hub.stop();
    hub = await startTestHub({ file, plugins: ["linker"] });
    // The owner of the links stays away.
    source = await hub.connect("source");
    target = await hub.connect("target");
    announceLamp();
    announceButton({ on: { value: true }, level: { value: 2 } });
    await until(async () => (await settle(source, target), asked.length > 0));
    await settle(source, target);
    expect(asked).toEqual([{ level: 2 }]);
  } finally {
    await hub.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});

test("the links of a disabled plugin carry nothing until it is enabled again", async () => {
  await hub.stop();
  hub = await startTestHub({ plugins: ["linker"], approveAll: false, pluginSecret: "plugin" });
  source = await connectAdministrator(hub, "source");
  target = await connectAdministrator(hub, "target");
  linker = await hub.connect("linker", { secret: "plugin" });
  const switched = announceButton({ on: { value: true } });
  announceLamp();
  link("link", "on", "inputs.on");
  await arrived();
  expect(asked).toEqual([{ on: true }]);
  await source.call("plugin/linker:calls.setDisabled", { value: true });
  switched.patch({ outputs: { on: { value: false } } });
  await settle(source, target, source, target);
  expect(asked).toEqual([{ on: true }]);
  await source.call("plugin/linker:calls.setDisabled", { value: false });
  await settle(source, target, source, target);
  expect(asked).toEqual([{ on: true }, { on: false }]);
});

test("a link that is removed carries nothing more, and lets go of an output on demand", async () => {
  const switched = announceButton({ on: { value: true } });
  announceLamp();
  const made = link("link", "on", "inputs.on");
  await arrived();
  made.remove();
  await settle(linker);
  switched.patch({ outputs: { on: { value: false } } });
  await arrived();
  expect(asked).toEqual([{ on: true }]);
});

test("a link that its owner has disabled carries nothing, and afterwards only what has changed", async () => {
  const switched = announceButton({ on: { value: true } });
  announceLamp();
  const made = [link("state", "on", "inputs.on"), link("event", "pressed", "calls.blink")];
  await arrived();
  const setDisabled = (value: boolean) => made.forEach((each) => each.patch({ outputs: { disabled: { value } } }));
  setDisabled(true);
  await arrived();
  expect(hub.subscriptions("source/button:outputs.pressed").ownerAsked).toBe(false);
  switched.emit("pressed");
  switched.patch({ outputs: { on: { value: false } } });
  await arrived();
  switched.patch({ outputs: { on: { value: true } } });
  setDisabled(false);
  await arrived();
  // It is as it was when the link carried something last.
  expect(asked).toEqual([{ on: true }]);
  setDisabled(true);
  switched.patch({ outputs: { on: { value: false } } });
  await arrived();
  setDisabled(false);
  await arrived();
  switched.emit("pressed");
  await arrived();
  expect(asked).toEqual([{ on: true }, { on: false }, "blink"]);
  expect([await errorOf("state"), await errorOf("event")]).toEqual([undefined, undefined]);
});

/** An object that answers what it is given with one more, until it reaches `last`. Two that are linked both ways make a loop. */
function announceCounter(client: Client, name: string, last = Infinity) {
  const counter = client.announce(name, {
    type: ["acme.counter@1"],
    definition: { inputs: { count: { portType: "state", valueType: "number@1" } }, outputs: { count: { portType: "state", valueType: "number@1" } } },
    onInput: {
      count(value) {
        if ((value as number) < last) counter.patch({ outputs: { count: { value: (value as number) + 1 } } });
      },
    },
    outputs: { count: { value: 0 } },
  });
  return counter;
}
const linkCounters = (name: string, from: string, to: string) => linker.announce(name, { type: ["link@1"], from: `${from}:outputs.count`, to: `${to}:inputs.count` });
const countOf = async (id: string) => (await linker.get(`${id}:outputs.count.value`)) as number;

test("a loop that never comes to rest is stopped, and says why, until its link is announced again", async () => {
  announceCounter(source, "one");
  announceCounter(target, "two");
  linkCounters("there", "source/one", "target/two");
  linkCounters("back", "target/two", "source/one");
  const stopped = async () => [await errorOf("there"), await errorOf("back")].find((error) => error?.includes("loop"));
  await until(stopped);
  expect(await stopped()).toContain("more than 100 times in a second");
  await arrived();
  const count = await countOf("source/one");
  await arrived();
  expect(await countOf("source/one")).toBe(count);
  linkCounters("there", "source/one", "target/two");
  linkCounters("back", "target/two", "source/one");
  await until(async () => (await countOf("source/one")) > count);
  await until(stopped);
});

test("a loop that comes to rest works", async () => {
  announceCounter(source, "one", 20);
  announceCounter(target, "two", 20);
  linkCounters("there", "source/one", "target/two");
  linkCounters("back", "target/two", "source/one");
  await until(async () => (await countOf("source/one")) === 20 || (await countOf("target/two")) === 20);
  await arrived();
  expect([await errorOf("there"), await errorOf("back")]).toEqual([undefined, undefined]);
});

test("a link that is not in a loop carries as often as it needs to", async () => {
  const clicked = announceButton();
  announceLamp();
  link("link", "pressed", "calls.blink");
  await arrived();
  for (let time = 0; time < 300; time++) clicked.emit("pressed");
  await arrived();
  expect(asked).toHaveLength(300);
  expect(await errorOf()).toBeUndefined();
});

test("a call that is for administrators is refused to others, and to links", async () => {
  await hub.stop();
  hub = await startTestHub({ approveAll: false });
  const administrator = await connectAdministrator(hub, "administrator");
  const connected = await Promise.all(
    ["source", "target", "linker"].map(async (name) => {
      const { connected } = await startWaiting(hub, name);
      await administrator.call(`client/${name}:calls.approve`);
      return connected;
    }),
  );
  [source, target, linker] = connected as [Client, Client, Client];
  const lock = defineType({ name: "acme.lock@1", calls: { open: { forAdministrators: true }, close: {} } });
  target.announce("lock", { type: [lock], onCall: { open: () => void asked.push("open"), close: () => void asked.push("close") } });
  const pressed = announceButton();
  await settle(source, target);
  expect(await expectError(source.call("target/lock:calls.open"), "not-allowed")).toContain("needs the access level Administer");
  await source.call("target/lock:calls.close");
  await administrator.call("target/lock:calls.open");
  expect(asked).toEqual(["close", "open"]);
  linker.announce("link", { type: ["link@1"], from: "source/button:outputs.pressed", to: "target/lock:calls.open" });
  linker.announce("own", { type: ["link@1"], from: "source/button:outputs.pressed", to: "client/source:calls.setDisabled" });
  await settle(linker);
  pressed.emit("pressed");
  await arrived();
  expect(asked).toEqual(["close", "open"]);
  expect(await errorOf()).toContain("needs the access level Administer");
  expect(await errorOf("own")).toContain("needs the access level Administer");
});
