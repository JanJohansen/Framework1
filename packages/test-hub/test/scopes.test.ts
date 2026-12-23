import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connect, type Client, type OwnedObject } from "@f1/sdk";
import { expectError, settle } from "./helpers.ts";
import { startRelay, type Relay } from "./relay.ts";

const on = "hue/lamp-3:outputs.on.value";

let hub: TestHub;
let relay: Relay;
let plugin: Client;
let browser: Client;
let lamp: OwnedObject;

beforeEach(async () => {
  hub = await startTestHub();
  relay = await startRelay(hub.url);
  plugin = await hub.connect("hue");
  browser = await connect({ url: relay.url, name: "browser-1" });
  lamp = plugin.announce("lamp-3", { type: ["lamp@1"], outputs: { on: { value: 1 } } });
  await settle(plugin, browser);
  relay.takeSent();
});

afterEach(async () => {
  browser.close();
  await relay.stop();
  await hub.stop();
});

test("closing a scope cancels its subscriptions, removes its listeners and closes the scopes inside it", async () => {
  const flow = browser.scope();
  const script = flow.scope().scope();
  const seen: unknown[] = [];
  const reported: unknown[] = [];
  const outside = browser.subscribe("hue/lamp-3:outputs.on");
  for (const scope of [flow, script]) {
    const subscription = scope.subscribe(on);
    subscription.onChange((data) => seen.push(data));
    await subscription.ready;
    scope.onError((error) => reported.push(error));
  }
  browser.onError(() => {});
  expect(seen).toEqual([1]);

  flow.close();
  await settle(browser);
  expect(hub.subscriptions(on).clients).toBe(0);

  lamp.patch({ outputs: { on: { value: 2 } } });
  browser.subscribe("IDX/type=lamp@1");
  await settle(plugin, browser);
  expect(seen).toEqual([1]);
  expect(reported).toEqual([]);
  expect(outside.data).toMatchObject({ value: 2 });
});

test("a closed scope cannot start anything that nobody would end", async () => {
  const outer = browser.scope();
  const inner = outer.scope();
  outer.close();
  outer.close();
  for (const scope of [outer, inner]) {
    expect(() => scope.subscribe(on)).toThrow("closed");
    expect(() => scope.scope()).toThrow("closed");
    expect(() => scope.onError(() => {})).toThrow("closed");
  }
  expect(await inner.get(on)).toBe(1);
});

test("a second scope that asks for the same data gets the latest value at once, without a message to the hub", async () => {
  await browser.scope().subscribe(on).ready;
  relay.takeSent();

  const second = browser.scope().subscribe(on);
  expect(second.data).toBe(1);
  await second.ready;
  await settle(browser);
  expect(relay.takeSent()).toEqual([]);
});

test("nothing is sent when a scope is replaced by another with the same subscriptions in the same running code", async () => {
  const first = browser.scope();
  await first.subscribe(on).ready;
  relay.takeSent();

  first.close();
  const second = browser.scope().subscribe(on);
  expect(second.data).toBe(1);
  await settle(browser);
  expect(relay.takeSent()).toEqual([]);

  lamp.patch({ outputs: { on: { value: 2 } } });
  await settle(plugin, browser);
  expect(second.data).toBe(2);
});

test("a subscription that is cancelled before the running code has finished is never sent", async () => {
  const subscription = browser.subscribe(on);
  subscription.cancel();
  await subscription.ready;
  await settle(browser);
  expect(relay.takeSent()).toEqual([]);
});

test("the owner is told at once when the last scope that needs the data closes, and not after a waiting time", async () => {
  const told: string[] = [];
  plugin.announce("button-1", { type: ["button@1"], whileNeeded: { pressed: () => () => told.push("stop") } });
  const scopes = [browser.scope(), browser.scope()];
  for (const scope of scopes) await scope.subscribe("hue/button-1:outputs.pressed").ready;
  relay.takeSent();

  // No timer runs from here on, so a message that waited for one would never be sent.
  jest.useFakeTimers();
  try {
    for (const scope of scopes) scope.close();
    await settle(browser, plugin);
  } finally {
    jest.useRealTimers();
  }
  expect(relay.takeSent()).toEqual([{ op: "unsubscribe", address: "hue/button-1:outputs.pressed" }]);
  expect(told).toEqual(["stop"]);
});

test("messages arrive in the order the author wrote them", async () => {
  const subscription = browser.subscribe(on);
  const answer = browser.get(on);
  await Promise.all([subscription.ready, answer]);
  expect(relay.takeSent()).toMatchObject([{ op: "subscribe" }, { op: "get" }]);
});

test("data that the author changes after sending it is sent as it was", async () => {
  const outputs = { on: { value: 2 } };
  lamp.patch({ outputs });
  outputs.on.value = 3;
  await settle(plugin);
  expect(await browser.get(on)).toBe(2);
});

test("closing the outermost scope ends the connection", async () => {
  const client = await hub.connect("browser-2");
  await client.scope().subscribe(on).ready;
  expect(hub.subscriptions(on).clients).toBe(1);
  client.close();
  await expectError(client.get(on), "offline");
  await settle(browser);
  expect(hub.subscriptions(on).clients).toBe(0);
});
