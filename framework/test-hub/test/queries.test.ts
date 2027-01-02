import { afterEach, beforeEach, expect, test } from "bun:test";
import { connect, defineType, patchInPlace, type Client, type ObjectQuery } from "@f1/sdk";
import { light, switchable } from "@f1/test-hub/types";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";
import { startRelay } from "./relay.ts";

let hub: TestHub;
let hue: Client;
let sonos: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startTestHub();
  hue = await hub.connect("hue");
  sonos = await hub.connect("sonos");
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  await hub.stop();
});

/** Two lamps, an outlet and a speaker. */
async function announceHome() {
  hue.announce("reading", { type: ["light@1", "lamp@1"], name: "Reading lamp", tags: { room: ["living room"] } });
  hue.announce("ceiling", { type: ["light@1", "lamp@2"], tags: { room: ["kitchen", "hall"], floor: ["1"] } });
  hue.announce("outlet", { type: ["outlet@1"], tags: { room: ["kitchen"] } });
  sonos.announce("speaker", { type: ["speaker@1"], tags: { room: ["living room"], address: ["00:17:88"] } });
  await settle(hue, sonos);
}

async function find(query: ObjectQuery): Promise<string[]> {
  const matches = browser.subscribe(query);
  await matches.ready;
  const found = Object.keys(matches.data).sort();
  expect(Object.keys(await browser.get(query)).sort()).toEqual(found);
  matches.cancel();
  return found;
}

test("a query finds objects by ID, type, tag, owner, and online or offline", async () => {
  await announceHome();
  expect(await find({ type: "light@1" })).toEqual(["hue/ceiling", "hue/reading"]);
  expect(await find({ id: "hue/outlet" })).toEqual(["hue/outlet"]);
  expect(await find({ tags: { room: "kitchen" } })).toEqual(["hue/ceiling", "hue/outlet"]);
  expect(await find({ owner: "sonos" })).toEqual(["sonos/speaker"]);
  expect(await find({ online: true, owner: ["hue", "sonos"] })).toHaveLength(4);
  expect(await find({ online: false })).toEqual([]);
  expect(await find({ owner: "nobody" })).toEqual([]);
});

test("a query for online accepts both values, and so finds every object", async () => {
  await announceHome();
  // The hub has its own objects too, such as the clients, so only what is announced here is named.
  const everything = await find({ online: [true, false] });
  expect(everything).toEqual(expect.arrayContaining(["hue/ceiling", "hue/outlet", "hue/reading", "sonos/speaker"]));
  expect(everything).toEqual(await find({ online: true }));
  expect(await find({ online: [false, true], owner: "sonos" })).toEqual(["sonos/speaker"]);
});

test("all conditions must be true, and each can list several values", async () => {
  await announceHome();
  expect(await find({ type: "light@1", tags: { room: "kitchen" } })).toEqual(["hue/ceiling"]);
  expect(await find({ tags: { room: "kitchen", floor: "1" } })).toEqual(["hue/ceiling"]);
  expect(await find({ type: "light@1", owner: "sonos" })).toEqual([]);
  expect(await find({ type: ["speaker@1", "outlet@1"] })).toEqual(["hue/outlet", "sonos/speaker"]);
  expect(await find({ tags: { room: ["living room", "hall"] }, owner: "hue", online: true })).toEqual(["hue/ceiling", "hue/reading"]);
});

test("a type without a version finds every version, and nothing that only begins the same", async () => {
  await announceHome();
  hue.announce("shade", { type: ["lampshade@1"] });
  await settle(hue);
  expect(await find({ type: "lamp" })).toEqual(["hue/ceiling", "hue/reading"]);
  expect(await find({ type: "lamp@1" })).toEqual(["hue/reading"]);
});

test("each match has the basic information, and nothing else", async () => {
  hue.announce("reading", {
    type: ["light@1"],
    name: "Reading lamp",
    description: "Beside the armchair",
    tags: { room: ["living room"] },
    outputs: { on: { value: true } },
  });
  hue.announce("nameless", { type: ["light@1"] });
  await settle(hue);
  const lamps = browser.subscribe({ type: "light" });
  expect(lamps.data).toEqual({});
  await lamps.ready;
  expect(lamps.data).toEqual({
    "hue/reading": { id: "hue/reading", type: ["light@1"], name: "Reading lamp", description: "Beside the armchair", tags: { room: ["living room"] }, owner: "hue", online: true },
    "hue/nameless": { id: "hue/nameless", type: ["light@1"], owner: "hue", online: true },
  });
});

test("an object appears, changes and disappears for the subscriber when it starts or stops matching", async () => {
  await announceHome();
  const kitchen = browser.subscribe({ type: "light@1", tags: { room: "kitchen" } });
  const seen: string[][] = [];
  const patches: unknown[] = [];
  kitchen.onChange((patch) => {
    patches.push(patch);
    seen.push(Object.keys(kitchen.data));
  });
  await kitchen.ready;

  const lamp = hue.announce("spot", { type: ["light@1"], tags: { room: ["kitchen"] } });
  await settle(hue, browser);
  expect(Object.keys(kitchen.data)).toEqual(["hue/ceiling", "hue/spot"]);

  lamp.patch({ name: "Spot" });
  await settle(hue, browser);
  expect(kitchen.data["hue/spot"]?.name).toBe("Spot");

  // Nothing that a match contains: its outputs are not in a match.
  lamp.patch({ outputs: { on: { value: true } } });
  await settle(hue, browser);

  lamp.patch({ tags: { room: ["hall"] } });
  await settle(hue, browser);
  expect(kitchen.data["hue/spot"]).toBeUndefined();

  lamp.patch({ tags: { room: ["hall", "kitchen"] } });
  await settle(hue, browser);
  expect(kitchen.data["hue/spot"]?.tags).toEqual({ room: ["hall", "kitchen"] });

  lamp.patch({ type: ["outlet@1"] });
  await settle(hue, browser);
  expect(kitchen.data["hue/spot"]).toBeUndefined();

  await hue.patch("hue/ceiling", null);
  await settle(hue, browser);
  expect(kitchen.data).toEqual({});
  const both = ["hue/ceiling", "hue/spot"];
  expect(seen).toEqual([["hue/ceiling"], both, both, ["hue/ceiling"], both, ["hue/ceiling"], []]);
  // Only what has changed: all of what is new, only the difference of what was there, and null for what is gone.
  const spot = { id: "hue/spot", type: ["light@1"], owner: "hue", online: true };
  expect(patches).toEqual([
    { "hue/ceiling": expect.objectContaining({ id: "hue/ceiling" }) },
    { "hue/spot": { ...spot, tags: { room: ["kitchen"] } } },
    { "hue/spot": { name: "Spot" } },
    { "hue/spot": null },
    { "hue/spot": { ...spot, name: "Spot", tags: { room: ["hall", "kitchen"] } } },
    { "hue/spot": null },
    { "hue/ceiling": null },
  ]);
});

test("the patches of a query, applied one after the other, give the same objects as its data", async () => {
  const lamp = hue.announce("reading", { type: ["light@1"], outputs: { on: { value: true }, error: { value: ["a", "b"] } } });
  const lamps = browser.subscribe({ type: "light" }, ["outputs"]);
  const own = {};
  lamps.onChange((patch) => patchInPlace(own, patch));
  await lamps.ready;
  await settle(hue, browser);
  lamp.patch({ outputs: { on: { value: false }, error: { value: ["b"] } }, name: "Reading lamp" });
  hue.announce("candle", { type: ["light@1"] });
  await settle(hue, browser, browser);
  expect(Object.keys(own)).toEqual(["hue/reading", "hue/candle"]);
  expect(own).toEqual(lamps.data);
  lamp.patch({ name: null, outputs: { on: null } });
  await settle(hue, browser);
  expect(own).toEqual(lamps.data);
  lamp.remove();
  await settle(hue, browser);
  expect(Object.keys(own)).toEqual(["hue/candle"]);
});

test("onChange of a value is only called when it is another one, and that of its output each time it is set, which its time shows", async () => {
  // Times that have passed. F1 changes one in the future to now, and two within the same millisecond would then be the same.
  const lamp = hue.announce("reading", { type: ["light@1"], outputs: { on: { value: true, ts: 1700000000000 }, level: { value: 1 } } });
  await settle(hue);
  const on = browser.subscribe("hue/reading:outputs.on.value");
  const output = browser.subscribe("hue/reading:outputs.on");
  const [changed, set]: unknown[][] = [[], []];
  on.onChange((value) => changed!.push(value));
  output.onChange((state) => set!.push((state as { value: unknown }).value));
  await Promise.all([on.ready, output.ready]);
  for (const [place, value] of [true, true, false].entries()) {
    lamp.patch({ outputs: { on: { value, ts: 1700000001000 + 1000 * place } } });
    await settle(hue, browser);
  }
  // Another output is not this one.
  lamp.patch({ outputs: { level: { value: 2 } } });
  await settle(hue, browser);
  expect(changed).toEqual([true, false]);
  expect(set).toEqual([true, true, true, false]);
});

test("onChange is called when the first answer arrives, also if nothing matches", async () => {
  const seen: unknown[] = [];
  const lamps = browser.subscribe({ type: "light@1" });
  lamps.onChange((data) => seen.push(data));
  await lamps.ready;
  await settle(browser);
  expect(seen).toEqual([{}]);
});

test("with a list of parts, the subscriber gets them for every match, also for matches that come later", async () => {
  const reading = hue.announce("reading", { type: [light, switchable], outputs: { on: { value: true } } });
  hue.announce("candle", { type: [light] });
  await settle(hue);
  const lamps = browser.subscribe({ type: light }, ["outputs.on", "description"]);
  await lamps.ready;
  expect(lamps.data["hue/reading"]?.outputs).toEqual({ on: { value: true, ts: expect.any(Number) } });
  expect(lamps.data["hue/candle"]).toEqual({ id: "hue/candle", type: ["light@1"], owner: "hue", online: true, outputs: {} });

  reading.patch({ outputs: { on: { value: false } }, description: "Beside the armchair" });
  await settle(hue, browser);
  expect(lamps.data["hue/reading"]).toMatchObject({ description: "Beside the armchair", outputs: { on: { value: false } } });

  // A match is shown together with its parts, so nobody takes a value on its way for one that is missing.
  const seen: unknown[] = [];
  lamps.onChange((patch) => seen.push(patch["hue/spot"]?.outputs?.on?.value));
  const spot = hue.announce("spot", { type: [light, switchable], outputs: { on: { value: true } } });
  await settle(hue, browser, browser);
  expect(seen).toEqual([true]);

  spot.remove();
  await settle(hue, browser, browser);
  expect(lamps.data["hue/spot"]).toBeUndefined();
  expect(hub.subscriptions("hue/spot:outputs.on").clients).toBe(0);
});

test("several parts that change in one message are told about once", async () => {
  // From earlier, since a time is not sent when it is the same millisecond as before.
  const lamp = hue.announce("reading", { type: ["light@1"], outputs: { on: { value: false }, brightness: { value: 0, ts: Date.now() - 1000 } } });
  await settle(hue);
  const lamps = browser.subscribe({ type: "light@1" }, ["outputs.on.value", "outputs.brightness"]);
  await lamps.ready;
  await settle(browser);
  const seen: unknown[] = [];
  lamps.onChange((patch) => seen.push(patch["hue/reading"]));
  lamp.patch({ outputs: { on: { value: true }, brightness: { value: 50 } } });
  await settle(hue, browser);
  expect(seen).toEqual([{ outputs: { on: { value: true }, brightness: { value: 50, ts: expect.any(Number) } } }]);
});

test("cancelling a query, or closing its scope, also cancels the parts of every match", async () => {
  hue.announce("reading", { type: ["light@1"], outputs: { on: { value: true } } });
  await settle(hue);
  const scope = browser.scope();
  const lamps = scope.subscribe({ type: "light@1" }, ["outputs.on"]);
  await lamps.ready;
  const seen: unknown[] = [];
  lamps.onChange((patch) => seen.push(patch));
  expect(hub.subscriptions("hue/reading:outputs.on").clients).toBe(1);

  scope.close();
  await hue.patch("hue/reading", { outputs: { on: { value: false } } });
  await settle(browser);
  expect(hub.subscriptions("hue/reading:outputs.on").clients).toBe(0);
  expect(await hub.queries()).toEqual([]);
  expect(seen).toEqual([]);
  expect(lamps.data["hue/reading"]?.outputs.on?.value).toBe(true);
});

test("identical queries share one index object, whatever order they are written in, until the last subscriber has left", async () => {
  const relay = await startRelay(hub.url);
  const page = await connect({ url: relay.url, name: "page" });
  await announceHome();
  relay.takeSent();

  const first = page.subscribe({ type: ["speaker@1", "light@1"], tags: { room: "kitchen", floor: "1" } });
  const second = page.subscribe({ tags: { floor: ["1"], room: ["kitchen", "kitchen"] }, type: ["light@1", "speaker@1"] });
  const elsewhere = browser.subscribe({ tags: { floor: "1", room: "kitchen" }, type: ["light@1", "speaker@1"] });
  await Promise.all([first.ready, second.ready, elsewhere.ready]);
  expect(relay.takeSent()).toHaveLength(1);
  expect(second.data).toEqual(first.data);
  const name = "IDX/tags.floor=1&tags.room=kitchen&type=light@1,speaker@1";
  expect(await hub.queries()).toEqual([name]);
  expect(hub.subscriptions(name).clients).toBe(2);

  first.cancel();
  second.cancel();
  await settle(page);
  expect(await hub.queries()).toEqual([name]);
  elsewhere.cancel();
  await settle(browser);
  expect(await hub.queries()).toEqual([]);

  // A client that disconnects has left too.
  await page.subscribe({ type: "light@1" }).ready;
  expect(await hub.queries()).toEqual(["IDX/type=light@1"]);
  page.close();
  await relay.stop();
  while ((await hub.queries()).length > 0) await settle(browser);
});

test("other queries do not find index objects", async () => {
  await announceHome();
  await browser.subscribe({ type: "light@1" }).ready;
  expect(await find({ type: "index" })).toEqual([]);
  for (const query of [{ online: true }, { owner: "f1" }]) {
    expect((await find(query)).filter((id) => id.startsWith("IDX/"))).toEqual([]);
  }
});

test("types can be found like everything else", async () => {
  hue.announce("reading", { type: [light, switchable] });
  await settle(hue);
  expect(await find({ type: "type@1" })).toEqual(["type/client@1", "type/history@1", "type/light@1", "type/link@1", "type/notifications@1", "type/recording-policy@1", "type/role@1", "type/roles@1", "type/switchable@1"]);
});

test("values with special characters work in a query", async () => {
  await announceHome();
  const tags = { "a.b=c": ["50 % & more, or less?"], "a.b": ["c=50"] };
  hue.announce("odd", { type: ["odd@1"], tags });
  await settle(hue);
  expect(await find({ tags: { address: "00:17:88" } })).toEqual(["sonos/speaker"]);
  expect(await find({ tags: { "a.b=c": "50 % & more, or less?" } })).toEqual(["hue/odd"]);
  expect(await find({ tags: { "a.b": "c=50" } })).toEqual(["hue/odd"]);
  expect(await find({ tags: { "a.b=c": "50" } })).toEqual([]);
});

test("a query follows changes whichever of its conditions is the rarest", async () => {
  // Few objects have the room at first, and later few have the type.
  const kitchen = browser.subscribe({ type: "light@1", tags: { room: "kitchen" } });
  await kitchen.ready;
  for (const number of [1, 2, 3]) hue.announce(`outlet-${number}`, { type: ["outlet@1"], tags: { room: ["kitchen"] } });
  await settle(hue);
  const again = sonos.subscribe({ type: "light@1", tags: { room: ["kitchen"] }, online: true });
  await again.ready;

  hue.announce("outlet-2", { type: ["light@1"], tags: { room: ["kitchen"] } });
  hue.announce("spot", { type: ["light@1"], tags: { room: ["hall"] } }).patch({ tags: { room: ["kitchen"] } });
  await settle(hue, browser, sonos);
  for (const { data } of [kitchen, again]) expect(Object.keys(data).sort()).toEqual(["hue/outlet-2", "hue/spot"]);
});

test("a query that cannot be answered is refused", async () => {
  expect(() => browser.subscribe({})).toThrow("condition");
  expect(() => browser.subscribe({ type: [] })).toThrow("type");
  expect(() => browser.subscribe({ type: "light" }, ["outputs..on"])).toThrow("address");
  await expectError(browser.get("IDX/type=light@1:hue"), "invalid");
  await expectError(browser.get("IDX/colour=red"), "invalid");
  await expectError(browser.get("IDX/type=%E0%A4%A"), "invalid");
  // One query has one name. Whoever writes it by hand is told the right one.
  expect(await expectError(browser.get("IDX/type=lamp@1&owner=hue"), "invalid")).toContain("IDX/owner=hue&type=lamp@1");
  await expectError(browser.patch("IDX/type=light@1", { name: "Mine" }), "not-found");
});

test("a lost match is a patch with null, and a changed one holds only what changed", async () => {
  const client = await connectRawClient(hub.url, "raw");
  const lamp = hue.announce("reading", { type: ["light@1"], name: "Old" });
  await settle(hue);
  client.send({ op: "subscribe", request: 1, address: "IDX/type=light@1" });
  const match = { id: "hue/reading", type: ["light@1"], name: "Old", owner: "hue", online: true };
  expect(await client.next()).toEqual({ op: "reply", request: 1, data: { "hue/reading": match } });
  lamp.patch({ name: null, tags: { room: ["hall"] } });
  expect(await client.next()).toEqual({ op: "patch", address: "IDX/type=light@1", data: { "hue/reading": { name: null, tags: { room: ["hall"] } } } });
  lamp.remove();
  expect(await client.next()).toEqual({ op: "patch", address: "IDX/type=light@1", data: { "hue/reading": null } });
});

test("values of a type of the plugin's own are known in a query", async () => {
  const plug = defineType({ name: "hue.plug@1", outputs: { power: { portType: "state", valueType: "number@1" } } });
  hue.announce("plug", { type: [plug], outputs: { power: { value: 5 } } });
  await settle(hue);
  const plugs = browser.subscribe({ type: plug }, ["outputs.power"]);
  await plugs.ready;
  const powers: (number | undefined)[] = Object.values(plugs.data).map(({ outputs }) => outputs.power?.value);
  expect(powers).toEqual([5]);
});

test("a query can ask for the calls of each match, to know what can be asked for right now", async () => {
  hue.announce("reading", { type: ["light@1"], onCall: { blink: () => {} } });
  hue.announce("ceiling", { type: ["light@1"] });
  await settle(hue);
  const lamps = browser.subscribe({ type: "light@1" }, ["calls"]);
  await lamps.ready;
  expect(lamps.data["hue/reading"]!.calls).toEqual({ blink: {} });
  expect(lamps.data["hue/ceiling"]!.calls).toBeUndefined();
});

test("a query can ask for the inputs of each match, to know what can be set right now", async () => {
  const plugin = await hub.connect("lamps");
  const lamp = plugin.announce("1", { type: ["dimmer@1"], onInput: { on: () => {}, level: () => {} } });
  plugin.announce("2", { type: ["dimmer@1"] });
  const page = await hub.connect("page");
  const lamps = page.subscribe({ type: "dimmer@1" }, ["inputs.on"]);
  await lamps.ready;
  expect(lamps.data["lamps/1"]?.inputs).toEqual({ on: {} });
  expect(lamps.data["lamps/2"]?.inputs).toEqual({});
  lamp.patch({ inputs: { on: null, level: null } });
  await settle(plugin, page);
  expect(lamps.data["lamps/1"]?.inputs).toEqual({});
});
