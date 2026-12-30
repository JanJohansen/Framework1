import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type HistoryEntry, type OwnedObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { settle } from "./helpers.ts";
import { startRelay, type Relay } from "./relay.ts";

// What a client measures and what happens while it has no contact with F1 is in the history afterwards.
let hub: TestHub;
let relay: Relay;
let acme: Client;
let browser: Client;
let object: OwnedObject<[typeof probe]>;
/** In milliseconds. The client corrects its clock with the time that F1 says when it connects, which is this much too early at the most. */
let connectingTook: number;

const probe = defineType({
  name: "acme.probe@1",
  outputs: {
    level: { portType: "state", valueType: "number@1", recording: true },
    mode: { portType: "state", valueType: "string@1", recording: true },
    place: { portType: "state", valueType: "json@1", recording: true },
    pressed: { portType: "event", valueType: "string@1", recording: true },
  },
});

/** A while ago, so that no time in a test is in the future. */
const start = Date.now() - 60_000;

beforeEach(async () => {
  hub = await startTestHub({ times: { offlineAfter: 10 } });
  relay = await startRelay(hub.url);
  const connectingFrom = Date.now();
  acme = await hub.connect("acme", { url: relay.url });
  connectingTook = Date.now() - connectingFrom;
  browser = await hub.connect("browser-1");
  object = acme.announce("a", { type: [probe], outputs: { level: { value: 1, ts: start }, mode: { value: "eco" }, place: { value: { room: "hall", shelf: 2 } } } });
  await settle(acme, browser, acme);
});

afterEach(async () => {
  await hub.stop();
  await relay.stop();
});

async function untilContact(isExpected: boolean) {
  while ((acme.connection === "connected") !== isExpected) await Bun.sleep(1);
}

/** Runs the function while there is no contact, for so long that F1 has noticed it. */
async function withoutContact(work: () => void | Promise<void>) {
  relay.holdBack();
  await untilContact(false);
  await work();
  while ((await browser.get("acme/a:online")) === true) await Bun.sleep(1);
  relay.leadTo(hub.url);
  await untilContact(true);
  await settle(acme, browser);
}

async function historyOf(output: string, id = "acme/a"): Promise<readonly HistoryEntry[]> {
  return (await browser.get(`${id}:outputs.${output}`, { history: {} })).entries;
}

test("the values are recorded with their own time, and there is no gap", async () => {
  await withoutContact(() => {
    for (const step of [1, 2, 3]) object.patch({ outputs: { level: { value: 1 + step, ts: start + step * 1000 } } });
  });
  expect(await historyOf("level")).toEqual([1, 2, 3, 4].map((value, step) => ({ ts: start + step * 1000, value })));
  expect(await browser.get("acme/a:outputs.level.value")).toBe(4);
});

test("a value without a time gets the one when it was sent", async () => {
  let [before, after] = [0, 0];
  await withoutContact(() => {
    before = Date.now();
    object.patch({ outputs: { mode: { value: "boost" } } });
    object.patch({ outputs: { mode: { value: "eco" } } });
    after = Date.now();
  });
  const entries = (await historyOf("mode")) as { ts: number; value: unknown }[];
  expect(entries.map(({ value }) => value)).toEqual(["eco", "boost", "eco"]);
  expect(entries[2]!.ts).toBeWithin(before - connectingTook, after + 1);
});

test("only a part of a value can have changed, and a part that is gone is gone", async () => {
  await withoutContact(() => {
    object.patch({ outputs: { place: { value: { shelf: 3 } as never } } });
    object.patch({ outputs: { place: { value: { shelf: null, floor: 1 } as never } } });
  });
  const entries = (await historyOf("place")) as readonly { value: unknown }[];
  expect(entries.map(({ value }) => value)).toEqual([{ room: "hall", shelf: 2 }, { room: "hall", shelf: 3 }, { room: "hall", floor: 1 }]);
  expect(await browser.get("acme/a:outputs.place.value")).toEqual({ room: "hall", floor: 1 });
});

test("events are recorded with the time when they happened, and those who subscribe are told", async () => {
  const heard: unknown[] = [];
  const pressed = browser.subscribe("acme/a:outputs.pressed");
  pressed.onEvent(({ data, ts }) => heard.push([data, ts]));
  await pressed.ready;
  let [before, after] = [0, 0];
  await withoutContact(() => {
    before = Date.now();
    object.emitAt(start + 5000, "pressed", "earlier");
    object.emit("pressed", "now");
    after = Date.now();
  });
  const entries = (await historyOf("pressed")).filter((entry) => "value" in entry);
  expect(entries[0]).toEqual({ ts: start + 5000, value: "earlier" });
  expect(entries[1]!.value).toBe("now");
  expect(entries[1]!.ts).toBeWithin(before - connectingTook, after + 1);
  expect(heard.map((event) => (event as unknown[])[0])).toEqual(["earlier", "now"]);
});

test("of more than 1,000, the oldest are lost, and nothing is known until the first that is left", async () => {
  await withoutContact(() => {
    for (let step = 1; step <= 1005; step++) object.patch({ outputs: { level: { value: 100 + step } } });
  });
  const { entries } = await browser.get("acme/a:outputs.level", { history: { entries: 2000 } });
  // The last of those that were lost is known, since the next one is only what is different from it.
  expect(entries.slice(0, 4).map((entry) => ("value" in entry ? entry.value : "missing"))).toEqual([1, "missing", 105, 106]);
  expect(entries.at(-1)).toMatchObject({ value: 1105 });
});

test("an output whose changes are all among the lost ones has a gap too", async () => {
  await withoutContact(async () => {
    object.patch({ outputs: { mode: { value: "boost" } } });
    await Bun.sleep(3);
    object.patch({ outputs: { mode: { value: "eco" } } });
    for (let step = 1; step <= 1001; step++) object.patch({ outputs: { level: { value: 100 + step } } });
  });
  expect((await historyOf("mode")).map((entry) => ("value" in entry ? entry.value : "missing"))).toEqual(["eco", "missing", "eco"]);
});

test("nothing is lost when F1 has been restarted meanwhile and knows nothing of the object", async () => {
  relay.holdBack();
  await untilContact(false);
  for (const value of ["boost", "off"]) {
    object.patch({ outputs: { mode: { value } } });
    await Bun.sleep(2);
  }
  // Another hub knows as little as one that has been restarted.
  const restarted = await startTestHub();
  relay.leadTo(restarted.url);
  await untilContact(true);
  browser = await restarted.connect("browser-1");
  await settle(acme, browser);
  const entries = await historyOf("mode");
  await restarted.stop();
  expect(entries.map((entry) => ("value" in entry ? entry.value : "missing"))).toEqual(["eco", "boost", "off"]);
});

test("an object that is new, one that is announced again, and one that is removed meanwhile", async () => {
  await withoutContact(() => {
    const fresh = acme.announce("b", { type: [probe], outputs: { level: { value: 7, ts: start + 1000 } } });
    fresh.patch({ outputs: { level: { value: 8, ts: start + 2000 } } });
    object = acme.announce("a", { type: [probe], outputs: { level: { value: 2, ts: start + 3000 } } });
    object.patch({ outputs: { level: { value: 3, ts: start + 4000 } } });
    const removed = acme.announce("c", { type: [probe], outputs: { level: { value: 5 } } });
    removed.patch({ outputs: { level: { value: 6 } } });
    removed.remove();
  });
  expect(await historyOf("level", "acme/b")).toEqual([{ ts: start + 1000, value: 7 }, { ts: start + 2000, value: 8 }]);
  expect(await historyOf("level")).toEqual([{ ts: start, value: 1 }, { ts: start + 3000, value: 2 }, { ts: start + 4000, value: 3 }]);
  expect(await browser.get("acme/a:outputs")).not.toHaveProperty("mode");
  await expect(browser.get("acme/c")).rejects.toMatchObject({ code: "not-found" });
});
