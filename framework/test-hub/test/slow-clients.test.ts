import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { createConnection } from "node:net";
import { connect, type Client, type OwnedObject } from "@f1/sdk";
import { holdTimers, startTestHub, type TestHub } from "@f1/test-hub";
import { settle } from "./helpers.ts";
import { startRelay } from "./relay.ts";

/** Much more than the system keeps for a connection when a few thousand of them are sent. */
const padding = "x".repeat(3000);

const endings: (() => unknown)[] = [];
let hub: TestHub;
let plugin: Client;
let lamp: OwnedObject;
let control: OwnedObject;

async function start(options?: Parameters<typeof startTestHub>[0]) {
  hub = await startTestHub(options);
  endings.push(hub.stop);
  plugin = await hub.connect("hue");
  control = plugin.announce("control", { type: ["control@1"] });
  lamp = plugin.announce("lamp", { type: ["lamp@1"], outputs: { level: { value: 0 } } });
  plugin.announce("large", { type: ["large@1"], outputs: { text: { value: padding } } });
}

/** Starts a hub that asks its clients whether they are there when the test says so. Returns what goes on until nobody subscribes to the log any more. */
async function startAsking() {
  const pingEvery = 12_345;
  const pings = holdTimers(pingEvery);
  endings.push(pings.release);
  await start({ times: { pingEvery } });
  return async () => {
    while (hub.subscriptions("hue/lamp:outputs.log").clients > 0) {
      pings.pass();
      // The plugin reads, so it has answered when its next message has arrived.
      await settle(plugin, plugin);
    }
  };
}

beforeEach(() => start());

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

interface Report {
  events: number[];
  lost: { after: number; count: number }[];
  changes: number;
  replies: number;
  level: number;
  whole: unknown;
  query: object;
}

/** Starts the client that stops reading, and waits until it does. */
async function startPaused<Result = Report>(requests = 0, program = "slow-client.ts") {
  const client = Bun.spawn([process.execPath, `${import.meta.dir}/${program}`, hub.url], { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
  endings.push(() => client.kill());
  const lines = client.stdout.pipeThrough(new TextDecoderStream()).getReader();
  let text = "";
  const nextLine = async () => {
    while (!text.includes("\n")) {
      const { value, done } = await lines.read();
      if (done) throw new Error("The slow client has ended");
      text += value;
    }
    const line = text.slice(0, text.indexOf("\n")).trim();
    text = text.slice(text.indexOf("\n") + 1);
    return line;
  };
  expect(await nextLine()).toBe("ready");
  await settle(plugin);
  control.emit("pause", requests);
  expect(await nextLine()).toBe("paused");
  return {
    process: client,
    /** Lets it read again, and returns what it has received when it has read everything. */
    async resume(): Promise<Result> {
      control.emit("finish");
      await settle(plugin);
      client.stdin.write("\n");
      await client.stdin.flush();
      return JSON.parse(await nextLine());
    },
  };
}

const numbersFrom = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, index) => first + index);

test("a client that stops reading delays nobody, gets the latest values, and is told how many events it missed", async () => {
  const fast = await hub.connect("fast");
  const seen: number[] = [];
  fast.subscribe("hue/lamp:outputs.log").onEvent(({ data }) => seen.push((data as { number: number }).number));
  const level = fast.subscribe("hue/lamp:outputs.level.value");
  await settle(fast, plugin);
  const slow = await startPaused();

  const total = 5000;
  for (let number = 1; number <= total; number++) {
    lamp.patch({ outputs: { level: { value: number } } });
    lamp.emit("log", { number, padding });
    if (number % 500) continue;
    // Until the fast client has read them all, which would never happen if the paused one held it up.
    await settle(plugin, fast);
  }
  await settle(plugin, fast);
  expect(seen).toEqual(numbersFrom(1, total));
  expect(level.data).toBe(total);

  const { events, lost, level: last, changes } = await slow.resume();
  expect(last).toBe(total);
  expect(changes).toBeLessThan(total);
  // It has what was on its way when it stopped, then a hole, and at last the 1,000 latest. There are more holes when the system made room for more meanwhile.
  expect(lost).not.toBeEmpty();
  expect(events.slice(-1000)).toEqual(numbersFrom(total - 999, total));
  // Each event has either come, in order, or is counted in the hole where it is missing.
  const expected: number[] = [];
  let next = 1;
  for (const [index, { after, count }] of lost.entries()) {
    expected.push(...numbersFrom(next, next + after - (lost[index - 1]?.after ?? 0) - 1));
    next += after - (lost[index - 1]?.after ?? 0) + count;
  }
  expect(events).toEqual([...expected, ...numbersFrom(next, total)]);
});

test("a client that catches up has exactly what the others have, whatever has happened to the objects", async () => {
  const fast = await hub.connect("fast");
  const whole = fast.subscribe("hue/changing");
  const query = fast.subscribe({ owner: "hue" }, ["outputs.level"]);
  const describe = (level: number) => ({ type: ["lamp@1"], name: "Old", tags: { room: ["Hall"] }, outputs: { level: { value: level }, extra: { value: { a: 1, b: 2 } } } });
  plugin.announce("changing", describe(0));
  const gone = plugin.announce("gone", { type: ["lamp@1"] });
  await settle(plugin);
  const slow = await startPaused();
  // First, so that everything else has to wait.
  for (let number = 0; number < 3000; number++) lamp.emit("log", { number, padding });

  let changing = plugin.announce("changing", describe(1));
  changing.patch({ outputs: { extra: null } });
  changing.patch({ outputs: { extra: { value: { c: 3 } } } });
  gone.remove();
  plugin.announce("new", { type: ["lamp@1"], outputs: { level: { value: 5 } } });
  changing.remove();
  changing = plugin.announce("changing", { type: ["other@1"], outputs: { extra: { value: { d: 4 } } } });
  changing.patch({ outputs: { extra: { value: "a text" } } });
  changing.patch({ outputs: { extra: { value: { e: 5 } } } });
  changing.patch({ tags: { room: ["Kitchen"] } });
  await settle(plugin, fast);

  const report = await slow.resume();
  expect(report.whole).toEqual(whole.data);
  expect(report.whole).toMatchObject({ type: ["other@1"], outputs: { extra: { value: { e: 5 } } } });
  expect(report.query).toEqual(query.data);
  expect(Object.keys(report.query).sort()).toEqual(["hue/changing", "hue/control", "hue/lamp", "hue/large", "hue/new"]);
});

test("replies are never dropped", async () => {
  const slow = await startPaused(3000);
  for (let number = 0; number < 3000; number++) lamp.emit("log", { number, padding });
  await settle(plugin);
  expect((await slow.resume()).replies).toBe(3000);
});

test("an owner that reads slowly gets the latest value of each input, in the order they were asked for", async () => {
  const page = await hub.connect("page");
  const { resume } = await startPaused<{ asked: [string, unknown][]; inputs: unknown }>(0, "slow-owner.ts");
  const text = "x".repeat(100_000);
  // Much more than the system keeps for a connection, and only one of the inputs is about it.
  for (let number = 1; number <= 300; number++) {
    const sender = number % 2 ? page : plugin;
    await sender.patch("slow/lamp", { inputs: { on: { value: `${number} ${text}` }, level: { value: number } } });
  }
  await page.patch("slow/lamp", { inputs: { on: { value: "last" } } });
  const { asked, inputs } = await resume();
  expect(asked.slice(-2)).toEqual([["level", 300], ["on", "last"]]);
  // It got the first ones, which were on their way when it stopped.
  expect(asked[0]).toEqual(["on", `1 ${text}`]);
  expect(asked.length).toBeLessThan(300);
  // It also follows its own object, and that is something else than being asked.
  expect(inputs).toMatchObject({ on: { value: "last" }, level: { value: 300 } });
});

test("a client that reads nothing for a long time is disconnected", async () => {
  const untilDisconnected = await startAsking();
  const slow = await startPaused();
  for (let number = 0; number < 3000; number++) lamp.emit("log", { number, padding });
  await untilDisconnected();
  expect(slow.process.exitCode).toBeNull();
  // The others are still there.
  expect(await plugin.get("hue/lamp:outputs.level.value")).toBe(0);
});

test("a client that reads nothing is disconnected, also if it keeps sending", async () => {
  const untilDisconnected = await startAsking();
  const { host, hostname, port } = new URL(hub.url);
  // A WebSocket always reads, so this has to be done by hand.
  const socket = createConnection(Number(port), hostname);
  socket.on("error", () => {});
  const headers = ["Upgrade: websocket", "Connection: Upgrade", "Sec-WebSocket-Version: 13", "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ=="];
  socket.write(["GET / HTTP/1.1", `Host: ${host}`, ...headers, "", ""].join("\r\n"));
  await new Promise((resolve) => socket.once("data", resolve));
  socket.pause();
  const send = (message: object) => socket.write(asFrame(JSON.stringify(message)));
  send({ op: "hello", protocol: [1], name: "deaf" });
  send({ op: "subscribe", request: 1, address: "hue/lamp:outputs.log" });
  while (hub.subscriptions("hue/lamp:outputs.log").clients === 0) await Bun.sleep(1);

  const sending = setInterval(() => send({ op: "get", request: 2, address: "hue/large" }), 5);
  endings.push(() => {
    clearInterval(sending);
    socket.destroy();
  });
  await untilDisconnected();
  // The others are still there.
  expect(await plugin.get("hue/lamp:outputs.level.value")).toBe(0);
});

/** A short text as a client sends it over a WebSocket. The four zeros are the mask, which leaves it readable. */
function asFrame(text: string): Buffer {
  return Buffer.concat([Buffer.from([0x81, 0x80 | text.length, 0, 0, 0, 0]), Buffer.from(text)]);
}

test("the author is told about lost events on the subscription, and otherwise in the console", async () => {
  const relay = await startRelay(hub.url);
  endings.push(relay.stop);
  const page = await connect({ url: relay.url, name: "page" });
  endings.push(page.close);
  const warned = spyOn(console, "warn").mockImplementation(() => {});
  endings.push(() => warned.mockRestore());
  const scope = page.scope();
  const log = scope.subscribe("hue/lamp:outputs.log");
  const lost: number[] = [];
  log.onLost((count) => lost.push(count));
  await log.ready;

  relay.sendToClients({ op: "lost", address: "hue/lamp:outputs.log", count: 37 });
  while (lost.length === 0) await Bun.sleep(1);
  expect(lost).toEqual([37]);
  expect(warned).not.toHaveBeenCalled();

  scope.close();
  const silent = page.subscribe("hue/lamp:outputs.log");
  silent.onEvent(() => {});
  await silent.ready;
  relay.sendToClients({ op: "lost", address: "hue/lamp:outputs.log", count: 5 });
  while (warned.mock.calls.length === 0) await Bun.sleep(1);
  expect(String(warned.mock.calls[0])).toContain("5 events of hue/lamp:outputs.log were lost");
  expect(lost).toEqual([37]);
});
