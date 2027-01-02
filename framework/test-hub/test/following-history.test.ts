import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type History, type OwnedObject, type Subscription } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError, settle, until } from "./helpers.ts";
import { startRelay, type Relay } from "./relay.ts";

// Earlier and new entries in one subscription.
let hub: TestHub;
let acme: Client;
let relay: Relay;
let browser: Client;

const probe = defineType({
  name: "acme.probe@1",
  outputs: {
    level: { portType: "state", valueType: "number@1", recording: true },
    free: { portType: "state", valueType: "number@1" },
    pressed: { portType: "event", valueType: "string@1", recording: true },
  },
});
let object: OwnedObject<[typeof probe]>;

beforeEach(async () => {
  hub = await startTestHub({ times: { offlineAfter: 10 } });
  acme = await hub.connect("acme");
  relay = await startRelay(hub.url);
  browser = await hub.connect("browser-1", { url: relay.url });
  object = acme.announce("a", { type: [probe], outputs: { level: { value: 1 }, free: { value: 1 } } });
  await settle(acme, browser, acme);
});

afterEach(async () => {
  await hub.stop();
  await relay.stop();
});

const valuesIn = ({ data }: Subscription<History>) => data?.entries.map((entry) => ("value" in entry ? entry.value : "missing"));

test("what was recorded comes first, and then each new entry, once", async () => {
  object.patch({ outputs: { level: { value: 2 } } });
  await settle(acme);
  const levels = browser.subscribe("acme/a:outputs.level", { history: { entries: 100 } });
  let changes = 0;
  levels.onChange(() => changes++);
  await levels.ready;
  expect(valuesIn(levels)).toEqual([1, 2]);
  expect(levels.data!.recording).toBe("numbers");
  object.patch({ outputs: { level: { value: 3 } } });
  await settle(acme, browser);
  expect(valuesIn(levels)).toEqual([1, 2, 3]);
  expect(changes).toBe(2);
});

test("nothing is lost or repeated when it goes on happening while the history is fetched", async () => {
  await settle(acme);
  let sent = 0;
  const send = () => object.emit("pressed", String(sent++));
  for (let index = 0; index < 20; index++) send();
  const presses = browser.subscribe("acme/a:outputs.pressed", { history: {} });
  for (let index = 0; index < 50; index++) {
    send();
    await Promise.resolve();
    if (index % 10 === 0) await Bun.sleep(1);
  }
  await presses.ready;
  send();
  await settle(acme, browser);
  expect(valuesIn(presses)).toEqual(Array.from({ length: sent }, (_, index) => String(index)));
});

test("after a lost connection, what happened meanwhile is there too", async () => {
  const levels = browser.subscribe("acme/a:outputs.level", { history: { seconds: 60 } });
  await levels.ready;
  const back = Promise.withResolvers<void>();
  browser.onConnection((state) => state === "connected" && back.resolve());
  relay.holdBack();
  object.patch({ outputs: { level: { value: 2 } } });
  object.patch({ outputs: { level: { value: 3 } } });
  await settle(acme);
  relay.leadTo(hub.url);
  await back.promise;
  await until(() => valuesIn(levels)?.length === 3);
  expect(valuesIn(levels)).toEqual([1, 2, 3]);
});

test("an output that is not recorded has only what happens from now on", async () => {
  const free = browser.subscribe("acme/a:outputs.free", { history: { entries: 5 } });
  await free.ready;
  await settle(browser);
  expect(valuesIn(free)).toEqual([1]);
  expect(free.data!.recording).toBe("off");
  object.patch({ outputs: { free: { value: 2 } } });
  await settle(acme, browser);
  expect(valuesIn(free)).toEqual([1, 2]);
});

test("only as many entries as were asked for are kept, and it ends when it is cancelled", async () => {
  const levels = browser.subscribe("acme/a:outputs.level", { history: { entries: 2 } });
  await levels.ready;
  for (const value of [2, 3, 4]) object.patch({ outputs: { level: { value } } });
  await settle(acme, browser);
  expect(valuesIn(levels)).toEqual([3, 4]);
  levels.cancel();
  object.patch({ outputs: { level: { value: 5 } } });
  await settle(acme, browser);
  expect(valuesIn(levels)).toEqual([3, 4]);
  // It stays asked for, because it is recorded.
  expect(hub.subscriptions("acme/a:outputs.level").clients).toBe(0);
});

test("an address without history fails, and a Date can be given", async () => {
  await expectError(browser.subscribe("acme/a:inputs.level", { history: {} }).ready, "invalid");
  const [entry] = (await browser.get("acme/a:outputs.level", { history: { from: new Date(1000) } })).entries;
  expect(entry).toMatchObject({ value: 1 });
  // An entry at the end of a period belongs to the next one.
  const before = await browser.get("acme/a:outputs.level", { history: { from: new Date(1000), to: new Date(entry!.ts) } });
  expect(before).toMatchObject({ from: 1000, to: entry!.ts, entries: [] });
  const after = await browser.get("acme/a:outputs.level", { history: { from: new Date(entry!.ts) } });
  expect(after.entries).toEqual([entry!]);
});

test("after compacted entries comes what the state is now, so that it is known what holds until the next change", async () => {
  for (let level = 2; level <= 40; level++) object.patch({ outputs: { level: { value: level } } });
  await settle(acme);
  const levels = browser.subscribe("acme/a:outputs.level", { history: { seconds: 60, maxEntries: 5 } });
  await levels.ready;
  const compacted = levels.data!.entries.filter((entry) => "count" in entry);
  expect(compacted.length).toBeGreaterThan(0);
  expect(levels.data!.entries.at(-1)).toEqual({ ts: compacted.at(-1)!.until, value: 40 });
  object.patch({ outputs: { level: { value: 41 } } });
  await settle(acme, browser);
  expect(valuesIn(levels)!.slice(-2)).toEqual([40, 41]);
});

test("when the object goes offline, nothing is known from then on, and it is seen at once", async () => {
  const levels = browser.subscribe("acme/a:outputs.level", { history: { seconds: 60 } });
  const compacted = browser.subscribe("acme/a:outputs.level", { history: { seconds: 60, maxEntries: 5 } });
  for (let level = 2; level <= 40; level++) object.patch({ outputs: { level: { value: level } } });
  await settle(acme);
  await Promise.all([levels.ready, compacted.ready]);
  acme.close();
  // A compacted entry says until when something was known, and a value would hold from then on.
  await until(() => "missing" in levels.data!.entries.at(-1)! && "until" in compacted.data!.entries.at(-1)!);
});
