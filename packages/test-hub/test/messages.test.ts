import { afterEach, beforeEach, expect, test } from "bun:test";
import { connect } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { expectError } from "./helpers.ts";
import { connectRawClient, openRawClient } from "./raw-client.ts";

let hub: TestHub;

beforeEach(async () => {
  hub = await startTestHub();
});

afterEach(async () => {
  await hub.stop();
});

const invalid = { code: "invalid", message: expect.any(String) };

test("several messages can be sent in one array, and are handled in order", async () => {
  const client = await openRawClient(hub.url);
  client.send([
    { op: "hello", protocol: [1], name: "hue" },
    { op: "set", address: "hue/lamp-3", data: { type: ["lamp@1"], outputs: { on: { value: true } } } },
    { op: "patch", request: 1, address: "hue/lamp-3", data: { outputs: { on: { value: false } } } },
    { op: "get", request: 2, address: "hue/lamp-3:outputs.on.value" },
  ]);

  expect(await client.next()).toEqual({ op: "welcome", protocol: 1, time: expect.any(Number) });
  expect(await client.next()).toEqual({ op: "reply", request: 1, data: null });
  expect(await client.next()).toEqual({ op: "reply", request: 2, data: false });
});

test("one message in an array that fails does not stop the others", async () => {
  const client = await connectRawClient(hub.url, "hue");
  client.send([
    { op: "get", request: 1, address: "hue/lamp-3" },
    "nonsense",
    { op: "set", request: 2, address: "hue/lamp-3", data: { type: ["lamp@1"] } },
  ]);

  expect(await client.next()).toMatchObject({ op: "reply", request: 1, error: { code: "not-found" } });
  expect(await client.next()).toEqual({ op: "error", error: invalid });
  expect(await client.next()).toEqual({ op: "reply", request: 2, data: null });
});

test("a patch holds only what changed, and is sent once however much of the object is subscribed to", async () => {
  const plugin = await connectRawClient(hub.url, "hue");
  const outputs = { on: { value: false, ts: 1000 }, brightness: { value: 50, ts: 1000 } };
  plugin.send({ op: "set", request: 1, address: "hue/lamp-3", data: { type: ["lamp@1"], name: "Lamp", outputs } });
  await plugin.next();

  const browser = await connectRawClient(hub.url, "browser-1");
  const narrow = await connectRawClient(hub.url, "browser-2");
  browser.send([
    { op: "subscribe", request: 1, address: "hue/lamp-3" },
    { op: "subscribe", request: 2, address: "hue/lamp-3:outputs.on" },
  ]);
  narrow.send([
    { op: "subscribe", request: 1, address: "hue/lamp-3:outputs.on.value" },
    { op: "subscribe", request: 2, address: "hue/lamp-3:outputs.brightness" },
  ]);
  for (const client of [browser, browser, narrow, narrow]) await client.next();

  plugin.send([
    { op: "patch", address: "hue/lamp-3", data: { name: "Lamp", outputs: { on: { value: true, ts: 2000 }, brightness: { value: 50, ts: 1000 } } } },
    { op: "patch", address: "hue/lamp-3", data: { name: "New name" } },
    { op: "patch", address: "hue/lamp-3", data: null },
  ]);

  expect(await browser.next()).toEqual({ op: "patch", address: "hue/lamp-3", data: { outputs: { on: { value: true, ts: 2000 } } } });
  expect(await browser.next()).toEqual({ op: "patch", address: "hue/lamp-3", data: { name: "New name" } });
  expect(await browser.next()).toEqual({ op: "patch", address: "hue/lamp-3", data: null });
  expect(await narrow.next()).toEqual({ op: "patch", address: "hue/lamp-3", data: { outputs: { on: { value: true } } } });
  expect(await narrow.next()).toEqual({ op: "patch", address: "hue/lamp-3", data: null });
});

test("unknown fields are ignored, in messages and in objects", async () => {
  const client = await openRawClient(hub.url);
  client.send({ op: "hello", protocol: [1], name: "hue", colour: "red" });
  await client.next();
  client.send({ op: "set", address: "hue/lamp-3", urgent: true, data: { type: ["lamp@1"], colour: "red", outputs: { on: { value: true, colour: "red" } } } });
  client.send({ op: "get", request: 1, address: "hue/lamp-3", urgent: true });

  const reply = (await client.next()) as { data: object };
  expect(reply.data).toMatchObject({ id: "hue/lamp-3", type: ["lamp@1"] });
  expect(JSON.stringify(reply.data)).not.toContain("colour");
});

test("a client that knows newer versions too gets one that both know", async () => {
  const client = await openRawClient(hub.url);
  client.send({ op: "hello", protocol: [1, 99], name: "hue" });
  expect(await client.next()).toMatchObject({ op: "welcome", protocol: 1 });
});

test("a client without a common protocol version is refused with that reason", async () => {
  const client = await openRawClient(hub.url);
  client.send({ op: "hello", protocol: [98, 99], name: "hue" });
  expect(await client.next()).toEqual({ op: "error", about: "hello", error: invalid });
  expect(await client.next()).toEqual({ op: "close", reason: "no-common-version" });
  await client.closed;
});

test("a client that does not say a proper hello first is refused", async () => {
  const eager = { op: "get", request: 1, address: "hue/lamp-3" };
  const nameless = { op: "hello", protocol: [1] };
  const slashed = { op: "hello", protocol: [1], name: "hue/lamp" };
  for (const message of [eager, nameless, slashed]) {
    const client = await openRawClient(hub.url);
    client.send(message);
    expect(await client.next()).toMatchObject({ error: invalid });
    expect(await client.next()).toEqual({ op: "close", reason: "invalid-hello" });
    await client.closed;
  }
});

test("nothing that a refused client has sent is carried out", async () => {
  const refused = await openRawClient(hub.url);
  refused.send([
    { op: "hello", protocol: [99], name: "hue" },
    { op: "hello", protocol: [1], name: "hue" },
    { op: "set", address: "hue/lamp-3", data: { type: ["lamp@1"] } },
  ]);
  await refused.closed;
  const browser = await hub.connect("browser-1");
  await expectError(browser.get("hue/lamp-3"), "not-found");
});

test("a ping is answered, also while the client waits for approval", async () => {
  const strict = await startTestHub({ approveAll: false });
  for (const { url } of [hub, strict]) {
    const client = await connectRawClient(url, "page", "made-up");
    client.send({ op: "ping", request: 1 });
    expect(await client.next()).toEqual({ op: "reply", request: 1, data: null });
    client.close();
  }
  await strict.stop();
});

test("an operation that is not built yet gives invalid, with a text that says so", async () => {
  const client = await connectRawClient(hub.url, "hue");
  client.send({ op: "set", address: "hue/lamp-3", data: { type: ["lamp@1"] } });

  const notBuilt = { code: "invalid", message: expect.stringContaining("not built yet") };
  const unbuilt = [
    { op: "emit", address: "hue/lamp-3:outputs.pressed", age: 5000 },
    { op: "call", address: "hue/lamp-3:calls.blink", data: {} },
    { op: "open", address: "hue/lamp-3:outputs.video", formats: [] },
    { op: "patch", address: "hue/lamp-3", data: { inputs: { on: { value: true } } } },
    { op: "patch", address: "hue/lamp-3", data: { config: { transition: 2 } } },
    { op: "get", address: "hue/lamp-3:outputs.on", history: { entries: 100 } },
    { op: "subscribe", address: "hue/lamp-3:outputs.on", history: { entries: 100 } },
    { op: "subscribe", address: "IDX/?" },
    { op: "get", address: "IDX/type=?" },
    { op: "patch", address: "hue/lamp-3", data: { outputs: { on: { value: true, age: 5000 } } } },
  ];
  for (const message of unbuilt) {
    client.send({ ...message, request: 7 });
    expect(await client.next()).toEqual({ op: "reply", request: 7, error: notBuilt });
  }

  client.send({ op: "call", address: "hue/lamp-3:calls.blink" });
  expect(await client.next()).toEqual({ op: "error", about: "call", address: "hue/lamp-3:calls.blink", error: notBuilt });
});

test("somebody who may not change an object still learns that inputs are not built yet", async () => {
  const plugin = await hub.connect("hue");
  plugin.announce("lamp-3", { type: ["lamp@1"] });
  await plugin.get("hue/lamp-3");
  const client = await connectRawClient(hub.url, "browser-1");
  client.send({ op: "patch", request: 1, address: "hue/lamp-3", data: { inputs: { on: { value: true } } } });
  expect(await client.next()).toMatchObject({ error: { code: "invalid", message: expect.stringContaining("not built yet") } });
});

test("a message with the wrong form gives invalid, and the connection goes on", async () => {
  const client = await connectRawClient(hub.url, "hue");
  client.sendText("{ not JSON");
  expect(await client.next()).toEqual({ op: "error", error: invalid });

  const wrong = [
    { op: "fly" },
    { op: "welcome" },
    { op: "get" },
    { op: "set", address: "hue/lamp-3" },
    { op: "set", address: "hue/lamp-3", data: null },
    { op: "set", address: "hue/lamp-3:outputs", data: { type: ["lamp@1"] } },
    { op: "hello", protocol: [1], name: "other" },
  ];
  for (const message of wrong) {
    client.send({ ...message, request: 7 });
    expect(await client.next()).toEqual({ op: "reply", request: 7, error: invalid });
  }

  client.send({ op: "get", address: "hue/lamp-3" });
  expect(await client.next()).toEqual({ op: "error", about: "get", address: "hue/lamp-3", error: invalid });

  client.send({ op: "set", request: 8, address: "hue/lamp-3", data: { type: ["lamp@1"] } });
  expect(await client.next()).toEqual({ op: "reply", request: 8, data: null });
});

test("an author is told why a client is refused", async () => {
  expect(await expectError(hub.connect("hue/lamp"), "invalid")).toContain("name");
});

test("an author is told when F1 cannot be reached", async () => {
  await expectError(connect({ url: "not an address", name: "hue" }), "invalid");

  const stopped = await startTestHub();
  await stopped.stop();
  await expectError(connect({ url: stopped.url, name: "hue" }), "offline");
});

test("an author who waits for an answer is told when the connection ends", async () => {
  const client = await hub.connect("hue");
  const answer = client.get("hue/lamp-3");
  client.close();
  await expectError(answer, "offline");
  await expectError(client.get("hue/lamp-3"), "offline");
});

test("the SDK accepts several messages from the hub in one array", async () => {
  const fakeHub = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: (request, server) => (server.upgrade(request) ? undefined : new Response()),
    websocket: {
      message(socket, text) {
        const { op, request, address } = JSON.parse(String(text));
        if (op === "hello") socket.send(JSON.stringify([{ op: "welcome", protocol: 1, time: 0 }]));
        if (op === "subscribe") {
          const change = { op: "patch", address: "hue/lamp-3", data: { name: "New" } };
          socket.send(JSON.stringify([{ op: "reply", request, data: { id: address, name: "Old" } }, change]));
        }
      },
    },
  });
  const client = await connect({ url: `ws://127.0.0.1:${fakeHub.port}`, name: "browser-1" });
  const subscription = client.subscribe("hue/lamp-3");
  await subscription.ready;
  expect(subscription.data?.name).toBe("New");
  client.close();
  await fakeHub.stop(true);
});
