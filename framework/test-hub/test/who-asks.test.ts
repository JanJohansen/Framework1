import { afterEach, beforeEach, expect, test } from "bun:test";
import { createRequestLog } from "@f1/core";
import { holdTimers, startTestHub, type HeldTimers, type TestHub } from "@f1/test-hub";
import type { Client, Subscription } from "@f1/sdk";
import { expectError, settle } from "./helpers.ts";

let hub: TestHub;
/** F1 computes these outputs once a second, which is when the test says so. */
let seconds: HeldTimers;
let reader: Client;
let plugin: Client;

beforeEach(async () => {
  seconds = holdTimers(1000);
  hub = await startTestHub();
  reader = await hub.connect("reader");
  plugin = await hub.connect("hue");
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

/** Follows what a client has used, as the hub computes it. The subscription lasts until the test ends. */
async function requestsOf(name: string): Promise<Subscription<{ address: string; ts: number }[]>> {
  const subscription = reader.subscribe(`client/${name}:outputs._requests.value`) as Subscription<{ address: string; ts: number }[]>;
  await subscription.ready;
  return subscription;
}

/** A lamp with an input `on` and a call `blink`, which the owner answers as given. */
function announceLamp(onBlink: () => unknown = () => null) {
  return plugin.announce("lamp-3", {
    type: ["lamp@1"],
    outputs: { on: { value: false } },
    onInput: { on: () => {} },
    onCall: { blink: onBlink },
  });
}

test("a client's requests are noted, also while nobody looks, and given with the time of the last one", async () => {
  announceLamp();
  await settle(plugin);
  const browser = await hub.connect("browser-1");
  const before = Date.now();
  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await settle(browser);

  const requests = await requestsOf("browser-1");
  expect(requests.data).toEqual([{ address: "hue/lamp-3:inputs.on", ts: expect.any(Number) }]);
  expect(requests.data![0]!.ts).toBeGreaterThanOrEqual(before);
});

test("a call is noted with its address, the most recent first", async () => {
  announceLamp();
  await settle(plugin);
  const browser = await hub.connect("browser-1");
  await browser.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await browser.call("hue/lamp-3:calls.blink");
  await settle(browser);

  const requests = await requestsOf("browser-1");
  expect(requests.data!.map(({ address }) => address)).toEqual(["hue/lamp-3:calls.blink", "hue/lamp-3:inputs.on"]);
});

test("a request that F1 accepts is noted even if the owner then fails, and one that F1 refuses is not", async () => {
  announceLamp(() => {
    throw new Error("the lamp is broken");
  });
  await settle(plugin);
  const browser = await hub.connect("browser-1");
  await expectError(browser.call("hue/lamp-3:calls.blink"), "failed");
  await expectError(browser.call("hue/lamp-3:calls.unknown"), "not-found");
  await expectError(browser.patch("hue/nothing-here", { inputs: { on: { value: true } } }), "not-found");
  await settle(browser);

  const requests = await requestsOf("browser-1");
  expect(requests.data!.map(({ address }) => address)).toEqual(["hue/lamp-3:calls.blink"]);
});

test("the requests are forgotten when the last connection of the client ends, and not before", async () => {
  announceLamp();
  await settle(plugin);
  const tab = await hub.connect("browser-1");
  const otherTab = await hub.connect("browser-1");
  await tab.patch("hue/lamp-3", { inputs: { on: { value: true } } });
  await settle(tab);
  tab.close();
  await settle(reader, otherTab);
  expect((await requestsOf("browser-1")).data!.length).toBe(1);

  otherTab.close();
  await settle(reader);
  // The value is checked once a second, so a new subscriber can get what was there up to a second ago.
  await pass(1);
  expect((await requestsOf("browser-1")).data).toEqual([]);
});

test("no client can change the requests of a client", async () => {
  await hub.connect("browser-1");
  await expectError(reader.patch("client/browser-1", { outputs: { _requests: { value: [] } } }), "not-allowed");
});

test("the requests are sent at most once a second, and only when they change", async () => {
  announceLamp();
  await settle(plugin);
  const browser = await hub.connect("browser-1");
  const requests = await requestsOf("browser-1");
  const sent: { address: string; ts: number }[][] = [];
  requests.onChange((data) => sent.push(data ?? []));

  for (let count = 0; count < 3; count++) await browser.patch("hue/lamp-3", { inputs: { on: { value: count % 2 === 0 } } });
  await settle(browser);
  await pass(1);
  expect(sent.length).toBe(1);
  expect(sent[0]).toHaveLength(1);

  await pass(2);
  expect(sent.length).toBe(1);
});

test("the log keeps the most recent addresses of each client, up to its limit, and forgets the rest", () => {
  const log = createRequestLog(3);
  log.note("kitchen", "hue/a:inputs.on", 1);
  log.note("kitchen", "hue/b:inputs.on", 2);
  log.note("kitchen", "hue/c:inputs.on", 3);
  log.note("kitchen", "hue/a:inputs.on", 4);
  log.note("kitchen", "hue/d:inputs.on", 5);
  expect(log.of("kitchen")).toEqual([
    { address: "hue/d:inputs.on", ts: 5 },
    { address: "hue/a:inputs.on", ts: 4 },
    { address: "hue/c:inputs.on", ts: 3 },
  ]);
  expect(log.of("tablet")).toEqual([]);
  log.forget("kitchen");
  expect(log.of("kitchen")).toEqual([]);
});
