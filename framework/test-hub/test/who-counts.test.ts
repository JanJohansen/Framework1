import { afterEach, beforeEach, expect, test } from "bun:test";
import { createTrafficCounter, type Traffic } from "@f1/core";
import { holdTimers, startTestHub, type HeldTimers, type TestHub } from "@f1/test-hub";
import type { Client, OwnedObject, Subscription } from "@f1/sdk";
import { expectError, settle } from "./helpers.ts";

let hub: TestHub;
/** F1 computes these outputs once a second, which is when the test says so. */
let seconds: HeldTimers;
let reader: Client;
let owner: Client;

beforeEach(async () => {
  seconds = holdTimers(1000);
  hub = await startTestHub();
  reader = await hub.connect("reader");
  owner = await hub.connect("hue");
});

afterEach(async () => {
  await hub.stop();
  seconds.release();
});

/** Lets this many seconds pass, one at a time, and waits until the reader has what came of each. */
async function pass(count: number): Promise<void> {
  for (let second = 0; second < count; second++) {
    seconds.pass();
    await settle(reader);
  }
}

/** Follows the traffic of a client, and keeps each value that arrives. The subscription lasts until the test ends. */
async function followTraffic(name: string): Promise<{ subscription: Subscription<Traffic | null>; values: (Traffic | null)[] }> {
  const subscription = reader.subscribe(`client/${name}:outputs._traffic.value`) as Subscription<Traffic | null>;
  const values: (Traffic | null)[] = [];
  subscription.onChange((value) => values.push(value ?? null));
  await subscription.ready;
  return { subscription, values };
}

/** The messages and bytes of all the values that arrived, added up, in each direction. */
function totalOf(values: readonly (Traffic | null)[]) {
  const total = { fromMessages: 0, fromBytes: 0, toMessages: 0, toBytes: 0 };
  for (const value of values) {
    if (value === null) continue;
    total.fromMessages += value.from.messages;
    total.fromBytes += value.from.bytes;
    total.toMessages += value.to.messages;
    total.toBytes += value.to.bytes;
  }
  return total;
}

function announceLamp(): OwnedObject {
  return owner.announce("lamp-1", { type: ["lamp@1"], outputs: { on: { value: false } } });
}

test("the traffic of a client is nothing until somebody follows it, and its first rate comes a second later", async () => {
  const browser = await hub.connect("browser-1");
  const { subscription, values } = await followTraffic("browser-1");
  expect(subscription.data).toBeUndefined();
  await pass(1);
  expect(values.length).toBe(1);
  expect(values[0]).toEqual({ from: { messages: 0, bytes: 0 }, to: { messages: 0, bytes: 0 } });
  browser.close();
});

test("messages and bytes are counted in each direction, as they are written", async () => {
  const lamp = announceLamp();
  await settle(owner);
  const browser = await hub.connect("browser-1");
  browser.subscribe("hue/lamp-1");
  await settle(browser);
  const { values } = await followTraffic("browser-1");
  // The clock stands still from here, so that a slow computer does not make the rates lower.
  await pass(1);

  for (let count = 0; count < 20; count++) lamp.patch({ outputs: { on: { value: count % 2 === 0 } } });
  await settle(owner, browser);
  for (let count = 0; count < 5; count++) await browser.get("hue/lamp-1");
  await pass(2);

  const total = totalOf(values);
  expect(total.toMessages).toBeGreaterThanOrEqual(20);
  expect(total.fromMessages).toBeGreaterThanOrEqual(5);
  expect(total.fromBytes).toBeGreaterThan(0);
  expect(total.toBytes).toBeGreaterThan(0);
});

test("nothing is counted while nobody follows the traffic, so what happened before is not in the first rate", async () => {
  announceLamp();
  await settle(owner);
  const browser = await hub.connect("browser-1");
  for (let count = 0; count < 50; count++) await browser.get("hue/lamp-1");
  const { values } = await followTraffic("browser-1");
  await pass(2);
  expect(totalOf(values)).toEqual({ fromMessages: 0, fromBytes: 0, toMessages: 0, toBytes: 0 });
});

test("a client that is not connected has no traffic", async () => {
  const browser = await hub.connect("browser-1");
  browser.close();
  await settle(reader);
  const { subscription, values } = await followTraffic("browser-1");
  await pass(1);
  expect(subscription.data).toBeUndefined();
  expect(values.every((value) => value === null)).toBe(true);
});

test("no client can change the traffic of a client", async () => {
  await hub.connect("browser-1");
  await expectError(reader.patch("client/browser-1", { outputs: { _traffic: { value: null } } }), "not-allowed");
});

test("the counter counts only once it is started, and gives rates once a second has passed", () => {
  const counter = createTrafficCounter();
  counter.count("kitchen", "from", 10);
  expect(counter.perSecond("kitchen", 5000)).toBeUndefined();

  counter.start("kitchen", 1000);
  counter.count("kitchen", "from", 100);
  counter.count("kitchen", "from", 50);
  counter.count("kitchen", "to", 40);
  expect(counter.perSecond("kitchen", 1500)).toBeUndefined();
  // Rates are whole numbers, so one message in two seconds is shown as one a second.
  expect(counter.perSecond("kitchen", 3000)).toEqual({
    from: { messages: 1, bytes: 75 },
    to: { messages: 1, bytes: 20 },
  });

  counter.count("kitchen", "to", 30);
  expect(counter.perSecond("kitchen", 4000)).toEqual({
    from: { messages: 0, bytes: 0 },
    to: { messages: 1, bytes: 30 },
  });

  // Asked for too early, the rate is still the last one, and what was counted is not lost.
  counter.count("kitchen", "to", 60);
  expect(counter.perSecond("kitchen", 4500)).toEqual({ from: { messages: 0, bytes: 0 }, to: { messages: 1, bytes: 30 } });
  expect(counter.perSecond("kitchen", 6000)).toEqual({ from: { messages: 0, bytes: 0 }, to: { messages: 1, bytes: 30 } });

  counter.stop("kitchen");
  counter.count("kitchen", "from", 10);
  expect(counter.perSecond("kitchen", 9000)).toBeUndefined();
});

test("the first rate after a client has been away is about the time since it came back", async () => {
  const first = await hub.connect("browser-1");
  const { values } = await followTraffic("browser-1");
  first.close();
  await settle(reader);
  await pass(3);
  const browser = await hub.connect("browser-1");
  announceLamp();
  await settle(owner);
  const before = values.length;
  for (let count = 0; count < 200; count++) await browser.get("hue/lamp-1");
  await pass(1);
  const after = values.slice(before).filter((value) => value !== null);
  // Spread over the four seconds since the last rate, it would be about 50 a second.
  expect(Math.max(...after.map(({ from }) => from.messages))).toBeGreaterThanOrEqual(200);
});

test("a timer that is a moment too early gets the new rate, and not the last one again", () => {
  const counter = createTrafficCounter();
  counter.start("browser-1", 0);
  for (let count = 0; count < 100; count++) counter.count("browser-1", "from", 10);
  expect(counter.perSecond("browser-1", 500)).toBeUndefined();
  expect(counter.perSecond("browser-1", 998)?.from.messages).toBe(100);
});
