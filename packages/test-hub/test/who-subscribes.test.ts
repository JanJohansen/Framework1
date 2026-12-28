import { afterEach, beforeEach, expect, test } from "bun:test";
import { holdTimers, startTestHub, type HeldTimers, type TestHub } from "@f1/test-hub";
import type { Client, Subscription } from "@f1/sdk";
import { expectError, settle } from "./helpers.ts";

let hub: TestHub;
/** F1 computes these outputs once a second, which is when the test says so. */
let seconds: HeldTimers;
let reader: Client;

beforeEach(async () => {
  seconds = holdTimers(1000);
  hub = await startTestHub();
  reader = await hub.connect("reader");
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

/** Follows what a client subscribes to, as the hub computes it. The subscription lasts until the test ends. */
async function listedBy(name: string): Promise<Subscription<string[]>> {
  const subscription = reader.subscribe(`client/${name}:outputs._subscriptions.value`) as Subscription<string[]>;
  await subscription.ready;
  return subscription;
}

async function announceLamp(): Promise<void> {
  const hue = await hub.connect("hue");
  hue.announce("lamp-1", { type: ["plug@1"], outputs: { on: { value: true } } });
  await settle(hue);
}

test("a client lists the addresses that it subscribes to, queries included", async () => {
  await announceLamp();
  const browser = await hub.connect("browser-1");
  browser.subscribe("hue/lamp-1:outputs.on");
  browser.subscribe({ type: "plug@1" });
  await settle(browser);

  const listed = await listedBy("browser-1");
  expect(listed.data).toEqual([...(await hub.queries()), "hue/lamp-1:outputs.on"].sort());
});

test("all connections of a client count together", async () => {
  await announceLamp();
  const tab = await hub.connect("browser-1");
  const otherTab = await hub.connect("browser-1");
  tab.subscribe("hue/lamp-1:outputs.on");
  otherTab.subscribe("hue/lamp-1");
  await settle(tab, otherTab);

  const listed = await listedBy("browser-1");
  expect(listed.data).toEqual(["hue/lamp-1", "hue/lamp-1:outputs.on"]);
});

test("a client that is not connected has no subscriptions", async () => {
  await announceLamp();
  const browser = await hub.connect("browser-1");
  browser.subscribe("hue/lamp-1:outputs.on");
  await settle(browser);
  browser.close();
  await settle(reader);

  const listed = await listedBy("browser-1");
  expect(listed.data).toEqual([]);
});

test("no client can change what a client subscribes to", async () => {
  await hub.connect("browser-1");
  await expectError(reader.patch("client/browser-1", { outputs: { _subscriptions: { value: ["hue/lamp-1"] } } }), "not-allowed");
});

test("it is sent only when it has changed, and at most once a second", async () => {
  await announceLamp();
  const browser = await hub.connect("browser-1");
  const listed = await listedBy("browser-1");
  const sent: string[][] = [];
  listed.onChange((data) => sent.push(data ?? []));

  // Five subscriptions in a row are sent together, not one message each.
  for (const number of [1, 2, 3, 4, 5]) browser.subscribe(`hue/lamp-${number}:outputs.on`);
  await settle(browser);
  await pass(1);
  expect(sent.length).toBe(1);
  expect(sent[0]).toHaveLength(5);

  // Nothing new, so nothing is sent.
  await pass(2);
  expect(sent.length).toBe(1);
});
