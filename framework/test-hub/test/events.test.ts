import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import type { Client, OutputEvent } from "@f1/sdk";
import { settle } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";

const pressed = "hue/button-1:outputs.pressed";

let hub: TestHub;
let plugin: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startTestHub();
  plugin = await hub.connect("hue");
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  await hub.stop();
});

test("an event says what happened, when, and who sent it", async () => {
  const button = plugin.announce("button-1", { type: ["button@1"] });
  await settle(plugin);
  const events: OutputEvent[] = [];
  const subscription = browser.subscribe(pressed);
  subscription.onEvent((event) => events.push(event));
  await subscription.ready;

  const before = Date.now();
  button.emit("pressed", { times: 2 });
  button.emit("pressed", { times: 2 });
  button.emit("pressed");
  await settle(plugin, browser);
  expect(events).toEqual([
    { data: { times: 2 }, ts: expect.any(Number), from: "hue" },
    { data: { times: 2 }, ts: expect.any(Number), from: "hue" },
    { data: undefined, ts: expect.any(Number), from: "hue" },
  ]);
  expect(events[0]!.ts).toBeWithin(before, Date.now() + 1);
  expect(subscription.data).toBeUndefined();
});

test("whileNeeded can send at once, and starts again for the next subscriber", async () => {
  let isRunning = false;
  const button = plugin.announce("button-1", {
    type: ["button@1"],
    outputs: { level: { onDemand: true } },
    whileNeeded: {
      pressed: () => {
        button.emit("pressed", "at once");
      },
      level: () => {
        isRunning = true;
        button.patch({ outputs: { level: { value: 7 } } });
        return () => (isRunning = false);
      },
    },
  });
  await settle(plugin);
  const events: unknown[] = [];
  const event = browser.subscribe(pressed);
  event.onEvent(({ data }) => events.push(data));
  await event.ready;
  expect(events).toEqual(["at once"]);

  for (const _ of ["first", "second"]) {
    const level = browser.subscribe("hue/button-1:outputs.level.value");
    await level.ready;
    expect(level.data).toBe(7);
    expect(isRunning).toBe(true);
    level.cancel();
    await settle(browser, plugin);
    expect(isRunning).toBe(false);
  }
});

test("what is needed is started again when the object is announced again, and stopped when it is removed", async () => {
  const told: string[] = [];
  const announce = (version: string) =>
    plugin.announce("button-1", {
      type: ["button@1"],
      whileNeeded: {
        pressed: () => {
          told.push(`start ${version}`);
          return () => told.push(`stop ${version}`);
        },
      },
    });
  announce("a");
  const events: unknown[] = [];
  const subscription = browser.subscribe(pressed);
  subscription.onEvent(({ data }) => events.push(data));
  await subscription.ready;
  await settle(plugin);

  const button = announce("b");
  button.emit("pressed", 1);
  await settle(plugin, browser);
  expect(told).toEqual(["start a", "stop a", "start b"]);
  expect(events).toEqual([1]);

  button.remove();
  expect(told).toEqual(["start a", "stop a", "start b", "stop b"]);
  await settle(plugin);
  announce("c").emit("pressed", "not needed yet");
  await settle(plugin, plugin, browser);
  expect(told.slice(4)).toEqual(["start c"]);
});

test("whileNeeded can use the object that announce returns, also when it is announced again while needed", async () => {
  const written = spyOn(console, "error").mockImplementation(() => {});
  let running = 0;
  function announce(version: string) {
    const button = plugin.announce("button-1", {
      type: ["button@1"],
      whileNeeded: {
        pressed: () => {
          running++;
          button.emit("pressed", version);
          return () => running--;
        },
      },
    });
  }
  announce("a");
  await settle(plugin);
  const events: unknown[] = [];
  const subscription = browser.subscribe(pressed);
  subscription.onEvent(({ data }) => events.push(data));
  await subscription.ready;

  announce("b");
  announce("c");
  await settle(plugin, plugin, browser);
  expect(events).toEqual(["a", "c"]);
  expect(running).toBe(1);
  expect(written).not.toHaveBeenCalled();
  written.mockRestore();
});

test("production stops when the owner closes its connection", async () => {
  const stopped = Promise.withResolvers<void>();
  plugin.announce("button-1", { type: ["button@1"], whileNeeded: { pressed: () => () => stopped.resolve() } });
  await settle(plugin);
  await browser.subscribe(pressed).ready;
  plugin.close();
  await stopped.promise;
});

test("a mistake in whileNeeded does not disturb the subscription", async () => {
  const written = spyOn(console, "error").mockImplementation(() => {});
  const mistake = new Error("A mistake in whileNeeded");
  const button = plugin.announce("button-1", {
    type: ["button@1"],
    whileNeeded: {
      pressed: () => {
        throw mistake;
      },
    },
  });
  await settle(plugin);
  const events: unknown[] = [];
  const subscription = browser.subscribe(pressed);
  subscription.onEvent(({ data }) => events.push(data));
  await subscription.ready;
  button.emit("pressed", 1);
  await settle(plugin, browser);
  expect(events).toEqual([1]);
  expect(written).toHaveBeenCalledWith(mistake);
  written.mockRestore();
});

test("the owner is not asked for an output that turns out to be a state that is always sent", async () => {
  const lamp = plugin.announce("lamp-3", { type: ["lamp@1"] });
  await settle(plugin);
  const value = browser.subscribe("hue/lamp-3:outputs.on.value");
  await value.ready;
  expect(hub.subscriptions("hue/lamp-3:outputs.on").ownerAsked).toBe(true);

  lamp.patch({ outputs: { on: { value: true } } });
  await settle(plugin, browser);
  expect(value.data).toBe(true);
  expect(hub.subscriptions("hue/lamp-3:outputs.on").ownerAsked).toBe(false);
});

test("the messages between a browser, the hub and an owner are those in the protocol", async () => {
  const owner = await connectRawClient(hub.url, "flow");
  const client = await connectRawClient(hub.url, "browser-2");
  const log = "flow/script-1:outputs.log";
  owner.send({ op: "set", request: 1, address: "flow/script-1", data: { type: ["script@1"] } });
  await owner.next();

  client.send({ op: "subscribe", request: 7, address: log });
  const asked = (await owner.next()) as { op: string; request: number; address: string };
  expect(asked).toEqual({ op: "subscribe", request: expect.any(Number), address: log });
  // Others are not delayed by an owner that has not answered yet, and an event is not lost.
  await browser.get("flow/script-1");
  owner.send({ op: "emit", address: log, data: "Early", ts: 1000 });
  expect(await client.next()).toEqual({ op: "emit", address: log, data: "Early", ts: 1000, from: "flow" });
  owner.send({ op: "reply", request: asked.request, data: null });
  expect(await client.next()).toEqual({ op: "reply", request: 7, data: null });

  client.send({ op: "unsubscribe", address: log });
  expect(await owner.next()).toEqual({ op: "unsubscribe", address: log });
});

test("the owner is no longer asked when the last subscriber loses its connection", async () => {
  plugin.announce("button-1", { type: ["button@1"] });
  const client = await connectRawClient(hub.url, "browser-2");
  client.send({ op: "subscribe", request: 1, address: pressed });
  await client.next();
  await settle(plugin);
  expect(hub.subscriptions(pressed)).toEqual({ clients: 1, ownerAsked: true });

  client.close();
  await client.closed;
  await settle(browser);
  expect(hub.subscriptions(pressed)).toEqual({ clients: 0, ownerAsked: false });
});

test("an event with a time in the future gets the time of the server", async () => {
  const owner = await connectRawClient(hub.url, "flow");
  owner.send({ op: "set", request: 1, address: "flow/script-1", data: { type: ["script@1"] } });
  await owner.next();
  const events: OutputEvent[] = [];
  browser.subscribe("flow/script-1:outputs.log").onEvent((event) => events.push(event));
  await owner.next();

  owner.send({ op: "emit", request: 2, address: "flow/script-1:outputs.log", ts: Date.now() + 3_600_000 });
  await owner.next();
  await settle(browser);
  expect(events[0]!.ts).toBeLessThanOrEqual(Date.now());
});

test("a client that waits gets an answer when the owner disappears or answers nonsense", async () => {
  const client = await connectRawClient(hub.url, "browser-2");
  const owner = await connectRawClient(hub.url, "flow");
  owner.send({ op: "set", address: "flow/script-1", data: { type: ["script@1"] } });
  client.send({ op: "get", request: 1, address: "nobody/nothing" });
  await client.next();

  client.send({ op: "subscribe", request: 2, address: "flow/script-1:outputs.log" });
  const asked = (await owner.next()) as { request: number };
  owner.send({ op: "reply", request: asked.request, data: "nonsense" });
  expect(await client.next()).toEqual({ op: "reply", request: 2, data: null });
  expect(await owner.next()).toMatchObject({ op: "error", about: "reply", error: { code: "invalid" } });

  client.send({ op: "subscribe", request: 3, address: "flow/script-1:outputs.other" });
  await owner.next();
  owner.close();
  expect(await client.next()).toEqual({ op: "reply", request: 3, data: null });
});

test("only the owner can send events, and only from an output of an object that exists", async () => {
  plugin.announce("button-1", { type: ["button@1"] });
  await settle(plugin);
  const stranger = await connectRawClient(hub.url, "browser-2");
  stranger.send({ op: "emit", request: 1, address: pressed });
  expect(await stranger.next()).toMatchObject({ error: { code: "not-allowed" } });
  stranger.send({ op: "emit", request: 2, address: "hue/button-2:outputs.pressed" });
  expect(await stranger.next()).toMatchObject({ error: { code: "not-found" } });
  stranger.send({ op: "emit", request: 3, address: "hue/button-1" });
  expect(await stranger.next()).toMatchObject({ error: { code: "invalid" } });
});

test("a connection that takes over the objects of a client is asked instead of the earlier one", async () => {
  const first = await connectRawClient(hub.url, "flow");
  const second = await connectRawClient(hub.url, "flow");
  const log = "flow/script-1:outputs.log";
  first.send({ op: "set", request: 1, address: "flow/script-1", data: { type: ["script@1"] } });
  await first.next();
  browser.subscribe(log);
  expect(await first.next()).toMatchObject({ op: "subscribe", address: log });

  second.send({ op: "set", address: "flow/script-1", data: { type: ["script@1"] } });
  expect(await second.next()).toMatchObject({ op: "subscribe", address: log });
  expect(await first.next()).toEqual({ op: "close", reason: "replaced" });
  await first.closed;
});

test("an event that is told about later has the time when it happened, and never a time in the future", async () => {
  const button = plugin.announce("button-1", { type: ["button@1"] });
  await settle(plugin);
  const events: OutputEvent[] = [];
  const subscription = browser.subscribe(pressed);
  subscription.onEvent((event) => events.push(event));
  await subscription.ready;

  button.emitAt(1700000000000, "pressed", "long");
  button.emitAt(Date.now() + 60_000, "pressed");
  await settle(plugin, browser);
  expect(events[0]).toEqual({ data: "long", ts: 1700000000000, from: "hue" });
  expect(events[1]!.ts).toBeLessThanOrEqual(Date.now());
});
