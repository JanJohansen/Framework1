import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineType, type Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectAdministrator, secretOf, startWaiting } from "./approving.ts";
import { expectError, settle, until } from "./helpers.ts";

// The hub allows what the rules of the role of a client say.
const lamp = defineType({
  name: "acme.lamp@1",
  inputs: { on: { portType: "state", valueType: "boolean@1" }, sound: { portType: "stream", valueType: { type: "bytes@1", formats: [{}] } } },
  outputs: { on: { portType: "state", valueType: "boolean@1" }, pressed: { portType: "event" }, picture: { portType: "stream", valueType: { type: "bytes@1", formats: [{}] } }, power: { portType: "state", valueType: "number@1" } },
  calls: { blink: {}, adjust: { accessLevel: "change" }, reset: { accessLevel: "administer" }, old: { forAdministrators: true } },
});

let hub: TestHub;
let administrator: Client;
let owner: Client;
let tablet: Client;
let asked: string[];

beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["acme", "linker"], pluginSecret: secretOf("plugin") });
  administrator = await connectAdministrator(hub, "browser-1");
  owner = await hub.connect("acme", { secret: secretOf("plugin") });
  await administrator.call("f1/roles:calls.add", { name: "Tablet" });
  const { connected } = await startWaiting(hub, "tablet");
  await administrator.call("client/tablet:calls.approve", { role: "role/tablet" });
  tablet = await connected;
  asked = [];
});
afterEach(() => hub.stop());

const change = (rules: object, role = "tablet") => administrator.call(`role/${role}:calls.change`, rules as never);
function announce(name: string, tags: Record<string, string[]> = {}) {
  const note = (what: string) => () => void asked.push(`${name} ${what}`);
  return owner.announce(name, {
    type: [lamp],
    name,
    tags,
    outputs: { on: { value: false }, power: { value: 5 } },
    onInput: { on: note("on") },
    onCall: { blink: note("blink"), adjust: note("adjust"), reset: note("reset"), old: note("old") },
    onStreamInput: { sound() {} },
    onStreamOutput: { picture() {} },
  } as never) as unknown as { patch(data: object): void; emit(output: string): void; remove(): void };
}
/** What the tablet can do with an object, by the names of the operations. */
async function possible(id: string): Promise<string[]> {
  const operations: Record<string, () => Promise<unknown>> = {
    get: () => tablet.get(id),
    input: () => tablet.patch(id, { inputs: { on: { value: true } } }),
    sound: async () => (await tablet.sendStream(`${id}:inputs.sound`)).close(),
    blink: () => tablet.call(`${id}:calls.blink`),
    config: () => tablet.patch(id, { config: { a: 1 } }),
    tags: () => tablet.patch(id, { userTags: { seen: ["yes"] } }),
    recording: () => tablet.patch(id, { recording: { "outputs.power": true } }),
    adjust: () => tablet.call(`${id}:calls.adjust`),
    reset: () => tablet.call(`${id}:calls.reset`),
    old: () => tablet.call(`${id}:calls.old`),
  };
  const done: string[] = [];
  for (const [name, attempt] of Object.entries(operations)) await attempt().then(() => done.push(name), ({ code }) => expect([name, code]).toEqual([name, expect.stringMatching(/not-allowed|not-found/)]));
  return done;
}

test("each level allows its operations and those before it", async () => {
  announce("lamp");
  await settle(owner);
  const read = ["get"];
  const use = [...read, "input", "sound", "blink"];
  const changing = [...use, "config", "tags", "recording", "adjust"];
  for (const [baseLevel, expected] of Object.entries({ none: [], read, use, change: changing, administer: [...changing, "reset", "old"] })) {
    await change({ baseLevel });
    expect([baseLevel, await possible("acme/lamp")]).toEqual([baseLevel, expected]);
  }
});

test("a client that is refused is told which level it needs, what its role has, and why", async () => {
  announce("lamp", { kind: ["lamp"] });
  await settle(owner);
  await change({ baseLevel: "change", tagRules: [{ tag: "Kind", level: "read" }] });
  const text = 'This needs the access level Use to "lamp". The role Tablet has Read, because of the tag “Kind”';
  expect(await expectError(tablet.call("acme/lamp:calls.blink"), "not-allowed")).toBe(text);
  expect(await expectError(tablet.patch("acme/lamp", { inputs: { on: { value: true } } }), "not-allowed")).toBe(text);
});

test("an owner has full access to its own objects, whatever its role says", async () => {
  await change({ baseLevel: "none" });
  const own = tablet.announce("screen", { type: [lamp], onInput: { on: () => void asked.push("own") }, onCall: { blink() {}, adjust() {}, reset() {}, old() {} } } as never);
  await tablet.patch(own.id, { config: { brightness: 3 } });
  await tablet.call("tablet/screen:calls.reset");
  expect(Object.keys(await tablet.get({ type: lamp.name }))).toEqual(["tablet/screen"]);
});

test("a link is checked as its owner, also when roles, types and tags change", async () => {
  const button = announce("button");
  announce("lamp", { room: ["hall"] });
  const linker = await hub.connect("linker", { secret: secretOf("plugin") });
  const problem = async (link = "link") => ((await administrator.get(`linker/${link}:outputs.error.value`)) as string[])[0];
  const press = async () => {
    button.emit("pressed");
    await settle(owner, linker, owner);
    return asked.splice(0);
  };
  linker.announce("link", { type: ["link@1"], from: "acme/button:outputs.pressed", to: "acme/lamp:calls.blink" } as never);
  await settle(linker);
  expect(await press()).toEqual(["lamp blink"]);
  await change({ tagRules: [{ tag: "room", level: "read" }] }, "plugin");
  expect(await press()).toEqual([]);
  expect(await problem()).toContain("needs the access level Use");
  owner.patch("acme/lamp", { tags: { room: null } } as never);
  await settle(owner);
  expect(await press()).toEqual(["lamp blink"]);
  // Somebody who may not read the source knows nothing of what happens there.
  await change({ tagRules: [], objectRules: [{ object: "acme/button", level: "none" }] }, "plugin");
  expect(await press()).toEqual([]);
  expect(await problem()).toBe('"acme/button" is not there');

  await change({ objectRules: [] }, "plugin");
  linker.announce("changing", { type: ["link@1"], from: "acme/button:outputs.pressed", to: "acme/lamp:calls.adjust" } as never);
  await settle(linker);
  expect(await press()).toEqual(["lamp blink"]);
  await change({ baseLevel: "administer" }, "plugin");
  expect(await press()).toEqual(["lamp blink", "lamp adjust"]);
  linker.announce("administering", { type: ["link@1"], from: "acme/button:outputs.pressed", to: "acme/lamp:calls.reset" } as never);
  await settle(linker);
  expect(await press()).toEqual(["lamp blink", "lamp adjust"]);
  expect(await problem("administering")).toContain("a link cannot make it");
});

test("with the level None, an object does not exist, and it comes and goes with the rules", async () => {
  announce("lamp", { room: ["hall"] });
  const camera = announce("camera", { room: ["attic"] });
  await settle(owner);
  const [object, output, missing, query] = [tablet.subscribe("acme/camera"), tablet.subscribe("acme/camera:outputs.power.value"), tablet.subscribe("acme/other"), tablet.subscribe({ type: lamp.name })];
  await Promise.all([object.ready, output.ready, missing.ready, query.ready]);
  const seen = () => [(object.data as { name?: string } | undefined)?.name, output.data, Object.keys(query.data).sort()];
  const all = ["camera", 5, ["acme/camera", "acme/lamp"]];
  const without = [undefined, undefined, ["acme/lamp"]];
  expect(seen()).toEqual(all);

  await change({ tagRules: [{ tag: "room", value: "attic", level: "none" }] });
  await settle(tablet);
  expect(seen()).toEqual(without);
  await expectError(tablet.get("acme/camera"), "not-found");
  await expectError(tablet.call("acme/camera:calls.blink"), "not-found");
  await expectError(tablet.patch("acme/camera", { inputs: { on: { value: true } } }), "not-found");
  await expectError(tablet.patch("acme/camera", { name: "Mine" }), "not-found");
  await expectError(tablet.receiveStream("acme/camera:outputs.picture"), "not-found");
  await expectError(tablet.get("acme/camera:outputs.power", { history: { from: 0, to: 1 } } as never), "not-found");
  expect(Object.keys(await tablet.get({ type: lamp.name }))).toEqual(["acme/lamp"]);
  const later = tablet.subscribe("acme/camera:outputs.on");
  await later.ready;
  expect(later.data).toBeUndefined();

  // Nothing of what happens to it is heard, and a tag can show it.
  camera.patch({ outputs: { power: { value: 7 } }, name: "Attic camera" });
  await settle(owner, tablet);
  expect(seen()).toEqual(without);
  camera.patch({ tags: { room: ["hall"] } });
  await settle(owner, tablet);
  expect(seen()).toEqual(["Attic camera", 7, ["acme/camera", "acme/lamp"]]);
  expect(query.data["acme/camera"]).toMatchObject({ name: "Attic camera", tags: { room: ["hall"] } });
  expect((later.data as { value: unknown }).value).toBe(false);
  camera.patch({ tags: { room: ["attic"] } });
  await settle(owner, tablet);
  expect(seen()).toEqual(without);

  // With another role, it is there at once.
  await administrator.call("client/tablet:calls.setRole", { role: "role/guest" });
  await settle(tablet);
  expect(seen()).toEqual(["Attic camera", 7, ["acme/camera", "acme/lamp"]]);
  await administrator.call("client/tablet:calls.setRole", { role: "role/tablet" });
  await settle(tablet);
  expect(seen()).toEqual(without);
});

test("a client that is given the role that it has already keeps it, and still follows its rules", async () => {
  announce("lamp");
  await settle(owner);
  const object = tablet.subscribe("acme/lamp");
  await object.ready;
  await administrator.call("client/tablet:calls.setRole", { role: "role/tablet" });
  await change({ baseLevel: "none" });
  await settle(tablet);
  expect(object.data).toBeUndefined();
});

test("somebody who may not read an object is not told its ID either", async () => {
  await change({ tagRules: [{ tag: "secret", level: "none" }] });
  const heard: unknown[] = [];
  const query = tablet.subscribe({ type: lamp.name });
  await query.ready;
  query.onChange(() => heard.push(Object.keys(query.data)));
  const hidden = announce("hidden", { secret: ["yes"] });
  hidden.patch({ name: "Another name" });
  hidden.remove();
  announce("lamp");
  await settle(owner, tablet);
  expect(heard).toEqual([["acme/lamp"]]);
});

test("the owner is asked for an output on demand only while somebody may read it", async () => {
  owner.announce("log", { type: [defineType({ name: "acme.log@1", outputs: { line: { portType: "event" } } })] });
  await settle(owner);
  const events: unknown[] = [];
  const line = tablet.subscribe("acme/log:outputs.line");
  line.onEvent((event) => void events.push(event));
  await line.ready;
  expect(hub.subscriptions("acme/log:outputs.line").ownerAsked).toBe(true);
  await change({ objectRules: [{ object: "acme/log", level: "none" }] });
  expect(hub.subscriptions("acme/log:outputs.line").ownerAsked).toBe(false);
  await change({ objectRules: [] });
  await until(() => hub.subscriptions("acme/log:outputs.line").ownerAsked);
});

test("streams end when the role does not allow them any more", async () => {
  announce("lamp");
  await settle(owner);
  await change({ baseLevel: "use" });
  const ended: string[] = [];
  (await tablet.receiveStream("acme/lamp:outputs.picture")).onClosed(() => ended.push("picture"));
  (await tablet.sendStream("acme/lamp:inputs.sound")).onClosed(() => ended.push("sound"));
  await change({ baseLevel: "read" });
  await until(() => ended.length === 1);
  expect(ended).toEqual(["sound"]);
  await administrator.patch("acme/lamp", { userTags: { secret: ["yes"] } });
  await change({ tagRules: [{ tag: "secret", level: "none" }] });
  await until(() => ended.length === 2);
});

test("what every client needs can be read with a role that allows nothing", async () => {
  await change({ baseLevel: "none" });
  for (const id of ["client/tablet", "role/tablet", "type/client@1"]) await tablet.get(id);
  await expectError(tablet.get("client/browser-1"), "not-found");
  expect(Object.keys(await tablet.get({ type: "role@1" }))).toEqual(["role/tablet"]);
});

test("a role that follows links refuses what leads to something that it may not use", async () => {
  announce("freezer", { protected: ["yes"] });
  announce("button");
  announce("relay");
  const linker = await hub.connect("linker", { secret: secretOf("plugin") });
  linker.announce("first", { type: ["link@1"], from: "acme/button:outputs.on", to: "acme/relay:inputs.on" } as never);
  linker.announce("second", { type: ["link@1"], from: "acme/relay:outputs.on", to: "acme/freezer:inputs.on" } as never);
  await settle(owner, linker);
  const protectedRule = { baseLevel: "use", tagRules: [{ tag: "protected", level: "read" }] };
  await change(protectedRule);
  await tablet.call("acme/button:calls.blink");
  const refused = (client: string) => tablet.call("f1/roles:calls.refusedObjects", { client, objects: ["acme/button"] });
  expect(await refused("tablet")).toEqual([]);

  await change({ ...protectedRule, followsLinks: true });
  expect(await expectError(tablet.call("acme/button:calls.blink"), "not-allowed")).toBe('Links lead from "button" to "freezer" that the role Tablet may not use, because of the tag “protected”');
  await expectError(tablet.patch("acme/button", { inputs: { on: { value: true } } }), "not-allowed");
  expect(await refused("tablet")).toEqual([{ id: "acme/freezer", name: "freezer", reason: "the tag “protected”" }]);
  expect(await refused("browser-1")).toEqual([]);
  // A link that is disabled leads nowhere.
  linker.patch("linker/second", { outputs: { disabled: { value: true } } } as never);
  await settle(linker);
  await tablet.call("acme/button:calls.blink");
});
