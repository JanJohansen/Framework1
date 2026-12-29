import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { connect, defineType, type Client, type F1Error, type OwnedObject } from "@f1/sdk";
import { holdTimers, startTestHub, type HeldTimers, type TestHub } from "@f1/test-hub";
import { expectError, settle, until } from "./helpers.ts";
import { connectRawClient } from "./raw-client.ts";
import { startRelay, type Relay } from "./relay.ts";

const lampType = defineType({ name: "hue.lamp@1", outputs: { on: { portType: "state", valueType: "boolean@1" } } });
const on = "hue/lamp-3:outputs.on.value";

const [offlineAfter, removedAfter] = [60, 61];

const endings: (() => unknown)[] = [];
let hub: TestHub;
let relay: Relay;
/** Connects through the relay, so its connection can be cut. */
let plugin: Client;
let browser: Client;

beforeEach(async () => {
  hub = await startHub();
  relay = await startRelay(hub.url);
  endings.push(relay.stop);
  plugin = await connectThroughRelay("hue");
  browser = await hub.connect("browser-1");
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

/** Times that are short enough to wait for, and that `hold` can tell from each other. */
async function startHub(options: Parameters<typeof startTestHub>[0] = {}): Promise<TestHub> {
  const started = await startTestHub({ times: { offlineAfter, removedAfter }, ...options });
  endings.push(started.stop);
  return started;
}

/** Lets the test decide when this time has passed. */
function hold(milliseconds: number): HeldTimers {
  const timers = holdTimers(milliseconds);
  endings.push(timers.release);
  return timers;
}

async function connectThroughRelay(name: string, options: object = {}): Promise<Client> {
  const client = await connect({ url: relay.url, name, ...options });
  endings.push(client.close);
  return client;
}

function announceLamp(): OwnedObject<[typeof lampType]> {
  return plugin.announce("lamp-3", { type: [lampType], name: "Reading lamp", outputs: { on: { value: false } } });
}

/** Cuts the connection of a client, and waits until it is back. */
async function interrupt(client: Client): Promise<void> {
  relay.disconnect();
  await until(() => client.connection !== "connected");
  await until(() => client.connection === "connected");
}

test("a client connects again by itself, and announces its objects with their latest values", async () => {
  const lamp = announceLamp();
  lamp.patch({ outputs: { on: { value: true } } });
  plugin.announce("lamp-4", { type: ["lamp@1"] }).remove();
  await settle(plugin);

  // F1 has been restarted, and knows nothing about the plugin.
  const restarted = await startHub();
  const page = await restarted.connect("browser-1");
  relay.holdBack();
  await until(() => plugin.connection === "connecting");
  lamp.patch({ name: "Changed without a connection" });
  plugin.announce("lamp-5", { type: ["lamp@1"] });
  relay.leadTo(restarted.url);
  await until(() => plugin.connection === "connected");
  await settle(plugin);

  expect(await page.get("hue/lamp-3")).toMatchObject({ type: ["hue.lamp@1"], name: "Changed without a connection", outputs: { on: { value: true } } });
  expect(await page.get("type/hue.lamp@1")).toMatchObject({ definition: { outputs: { on: { portType: "state" } } } });
  expect(Object.keys(await page.get({ owner: "hue" })).sort()).toEqual(["hue/lamp-3", "hue/lamp-5"]);
});

test("an object that is removed without a connection disappears when the connection is back", async () => {
  const errors: F1Error[] = [];
  plugin.onError((error) => errors.push(error));
  const [removed, returned] = ["removed", "returned"].map((name) => plugin.announce(name, { type: ["lamp@1"] }));
  announceLamp();
  await settle(plugin);
  const lamps = browser.subscribe({ owner: "hue" });
  await lamps.ready;
  relay.holdBack();
  await until(() => plugin.connection === "connecting");
  removed!.remove();
  returned!.remove();
  plugin.announce("returned", { type: ["lamp@1"], name: "Back" });
  await expectError(plugin.patch("hue/lamp-3", null), "offline");
  // Never known to F1, so there is nothing to remove.
  plugin.announce("unknown", { type: ["lamp@1"] }).remove();
  relay.leadTo(hub.url);
  await until(() => plugin.connection === "connected");
  await settle(plugin, browser);
  expect(Object.keys(lamps.data)).toEqual(["hue/returned"]);
  expect(lamps.data["hue/returned"]).toMatchObject({ name: "Back", online: true });
  expect(errors).toEqual([]);

  // Once is enough.
  relay.takeSent();
  await interrupt(plugin);
  await settle(plugin);
  expect(relay.takeSent().filter((message) => (message as { op: string }).op === "patch")).toEqual([]);
});

test("subscriptions go on after a lost connection, and get what has changed in the meantime", async () => {
  const lamp = (await hub.connect("sonos")).announce("speaker", { type: ["speaker@1"], outputs: { volume: { value: 1 } } });
  const page = await connectThroughRelay("page");
  const volume = page.subscribe("sonos/speaker:outputs.volume.value");
  const speakers = page.subscribe({ type: "speaker@1" }, ["outputs.volume"]);
  await Promise.all([volume.ready, speakers.ready]);
  const seen: unknown[] = [];
  volume.onChange((value) => seen.push(value));

  relay.holdBack();
  await until(() => page.connection === "connecting");
  lamp.patch({ outputs: { volume: { value: 2 } } });
  // The last known data stays, and what is asked for now waits.
  expect(volume.data).toBe(1);
  expect(speakers.data["sonos/speaker"]).toBeDefined();
  const name = page.subscribe("sonos/speaker:owner");
  relay.leadTo(hub.url);
  await name.ready;
  await settle(page, page);

  expect(name.data).toBe("sonos");
  expect(seen).toEqual([2]);
  expect(speakers.data["sonos/speaker"]?.outputs.volume).toMatchObject({ value: 2 });
  lamp.patch({ outputs: { volume: { value: 3 } } });
  await until(() => volume.data === 3);
  expect(hub.subscriptions("sonos/speaker:outputs.volume.value").clients).toBe(1);
});

test("a subscription that is cancelled without a connection is not renewed", async () => {
  const page = await connectThroughRelay("page");
  const subscription = page.subscribe(on);
  await subscription.ready;
  relay.holdBack();
  await until(() => page.connection === "connecting");
  subscription.cancel();
  relay.takeSent();
  relay.leadTo(hub.url);
  await until(() => page.connection === "connected");
  await settle(page);
  expect(relay.takeSent()).not.toContainEqual(expect.objectContaining({ address: on }));
});

test("the author can see whether there is a connection", async () => {
  const states: string[] = [];
  plugin.onConnection((state) => states.push(state));
  expect(plugin.connection).toBe("connected");
  relay.holdBack();
  await until(() => plugin.connection === "connecting");
  await expectError(plugin.get(on), "offline");
  relay.leadTo(hub.url);
  await until(() => plugin.connection === "connected");
  expect(states).toEqual(["connecting", "connected"]);
  plugin.close();
  expect(plugin.connection).toBe("closed");
});

test("a client tries again at once, then after 1, 2 and 4 seconds, and then every 5 seconds", async () => {
  const pauses: number[] = [];
  const realSetTimeout = globalThis.setTimeout;
  const waiting = spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, pause: number) => {
    pauses.push(pause);
    return realSetTimeout(run, 0);
  }) as typeof setTimeout);
  try {
    // The timers of the hub are not what this is about.
    const attempts = () => pauses.filter((pause) => pause !== offlineAfter && pause !== removedAfter);
    relay.refuse();
    await until(() => attempts().length >= 6);
    expect(attempts().slice(0, 6)).toEqual([0, 1000, 2000, 4000, 5000, 5000]);

    relay.leadTo(hub.url);
    await until(() => plugin.connection === "connected");
    const before = attempts().length;
    await interrupt(plugin);
    expect(attempts()[before]).toBe(0);
  } finally {
    waiting.mockRestore();
  }
});

test("objects are offline a while after their owner has gone, and are removed later", async () => {
  announceLamp();
  await settle(plugin);
  const lamp = browser.subscribe("hue/lamp-3");
  const online = browser.subscribe({ owner: "hue", online: true });
  const offline = browser.subscribe({ owner: "hue", online: false });
  await Promise.all([lamp.ready, online.ready, offline.ready]);
  const seen: unknown[] = [];
  lamp.onChange((data) => seen.push(data?.online));

  plugin.close();
  await until(() => offline.data["hue/lamp-3"]);
  expect(online.data).toEqual({});
  expect(lamp.data).toMatchObject({ online: false, name: "Reading lamp", outputs: { on: { value: false } } });
  await until(() => lamp.data === undefined);
  await settle(browser);
  expect(offline.data).toEqual({});
  expect(seen).toEqual([false, undefined]);
});

test("a quick interruption cannot be seen by others", async () => {
  const offline = hold(offlineAfter);
  announceLamp();
  await settle(plugin);
  const lamp = browser.subscribe("hue/lamp-3");
  await lamp.ready;
  const seen: unknown[] = [];
  lamp.onChange((data) => seen.push(data));
  await interrupt(plugin);
  await settle(plugin);
  expect(offline.waiting).toBe(1);
  offline.pass();
  await settle(plugin, browser);
  expect(seen).toEqual([]);
});

test("an object that is offline is online again when its owner returns, and is then not removed", async () => {
  const removal = hold(removedAfter);
  announceLamp();
  await settle(plugin);
  const lamp = browser.subscribe("hue/lamp-3:online");
  await lamp.ready;
  relay.holdBack();
  await until(() => lamp.data === false);
  relay.leadTo(hub.url);
  await until(() => lamp.data === true);
  expect(removal.waiting).toBe(1);
  removal.pass();
  await settle(plugin, browser);
  expect(lamp.data).toBe(true);
});

test("an object that its owner does not announce again is offline, also when the owner is back", async () => {
  announceLamp();
  plugin.announce("lamp-4", { type: [lampType] });
  await settle(plugin);
  plugin.close();
  const returned = await hub.connect("hue");
  returned.announce("lamp-3", { type: [lampType] });
  await until(async () => (await browser.get("hue/lamp-4:online")) === false);
  expect(await browser.get("hue/lamp-3:online")).toBe(true);
});

test("events and on-demand values flow again when their owner is back", async () => {
  const told: string[] = [];
  const button = plugin.announce("button-1", {
    type: ["button@1"],
    outputs: { level: { onDemand: true, value: 1 } },
    whileNeeded: {
      pressed: () => {
        told.push("start");
        return () => told.push("stop");
      },
    },
  });
  await settle(plugin);
  const events: unknown[] = [];
  const pressed = browser.subscribe("hue/button-1:outputs.pressed");
  pressed.onEvent(({ data }) => events.push(data));
  const level = browser.subscribe("hue/button-1:outputs.level.value");
  await Promise.all([pressed.ready, level.ready]);

  relay.disconnect();
  await until(() => plugin.connection === "connecting");
  button.emit("pressed", "heard later");
  button.patch({ outputs: { level: { value: 2 } } });
  await until(() => told.length === 3);
  expect(told).toEqual(["start", "stop", "start"]);
  button.emit("pressed", "back");
  await settle(plugin, browser);
  expect(events).toEqual(["heard later", "back"]);
  expect(level.data).toBe(2);
});

test("a value that changed without a connection replaces the one before, also when the time was given for that one", async () => {
  const lamp = plugin.announce("lamp-3", { type: [lampType], outputs: { on: { value: false, ts: Date.now() } } });
  await settle(plugin);
  relay.holdBack();
  await until(() => plugin.connection === "connecting");
  lamp.patch({ outputs: { on: { value: true } } });
  relay.leadTo(hub.url);
  await until(() => plugin.connection === "connected");
  await settle(plugin);
  expect(await browser.get(on)).toBe(true);
});

test("the latest connection that announces an object owns those of the client, and the earlier one stays away", async () => {
  announceLamp();
  await settle(plugin);
  const errors: F1Error[] = [];
  plugin.onError((error) => errors.push(error));
  const second = await hub.connect("hue");
  // Only to be connected takes nothing over.
  await settle(second, plugin);
  expect(plugin.connection).toBe("connected");

  second.announce("lamp-3", { type: [lampType], name: "From the second" });
  await until(() => plugin.connection === "closed");
  expect(errors.map(({ code }) => code)).toEqual(["conflict"]);
  await expectError(plugin.get(on), "offline");
  await expectError(plugin.subscribe(on).ready, "offline");
  await Bun.sleep(20);
  await settle(second);
  expect(second.connection).toBe("connected");
  expect(await browser.get("hue/lamp-3")).toMatchObject({ name: "From the second", online: true });
});

test("a client that is no longer approved waits again, and one that is refused stays away", async () => {
  // It has no secret, and is not what this is about.
  plugin.close();
  const forgetful = await startHub({ approveAll: false });
  const codes: string[] = [];
  const page = await connectThroughRelay("page", { secret: "made-up", onWaiting: (code: string) => codes.push(code) });
  relay.leadTo(forgetful.url);
  relay.disconnect();
  await until(() => page.connection === "waiting");
  expect(codes).toHaveLength(1);
  await expectError(page.get(on), "offline");

  // While it is away, another client gets the name.
  relay.holdBack();
  await until(() => page.connection === "connecting");
  const thief = await connectRawClient(forgetful.url, "page", "another secret");
  const errors: F1Error[] = [];
  page.onError((error) => errors.push(error));
  relay.leadTo(forgetful.url);
  await until(() => page.connection === "closed");
  expect(errors.map(({ code }) => code)).toEqual(["not-allowed"]);
  thief.close();
});

/** How often a client checks its connection. It gives up when nothing has come between four of them. */
const checkEvery = 5000;

test("a connection that goes silent without being closed is noticed, and made again", async () => {
  const checks = hold(checkEvery);
  const speaker = (await hub.connect("sonos")).announce("speaker", { type: ["speaker@1"], outputs: { volume: { value: 1 } } });
  const page = await connectThroughRelay("page");
  const volume = page.subscribe("sonos/speaker:outputs.volume.value");
  await volume.ready;
  const states: string[] = [];
  page.onConnection((state) => states.push(state));
  // That nothing happens does not mean that the connection is lost, since the client then asks for an answer.
  relay.takeSent();
  for (let round = 0; round < 5; round++) {
    checks.pass();
    checks.pass();
    await settle(page);
  }
  expect(relay.takeSent().filter((message) => (message as { op: string }).op === "ping")).toHaveLength(5);
  expect(states).toEqual([]);

  relay.freeze();
  speaker.patch({ outputs: { volume: { value: 2 } } });
  for (let round = 0; round < 4; round++) checks.pass();
  await until(() => volume.data === 2);
  expect(states).toEqual(["connecting", "connected"]);
});

test("an attempt to connect that gets no answer is given up, and so is waiting for approval at a hub that is gone", async () => {
  const checks = hold(checkEvery);
  const strict = await startHub({ approveAll: false });
  relay.leadTo(strict.url);
  const waiting = Promise.withResolvers<void>();
  const page = connect({ url: relay.url, name: "page", secret: "made-up", onWaiting: () => waiting.resolve() });
  const refused = expectError(page, "offline");
  await waiting.promise;
  relay.takeSent();
  checks.pass();
  checks.pass();
  await until(() => relay.takeSent().length > 0);
  expect(await Promise.race([refused, "still waiting"])).toBe("still waiting");
  relay.freeze();
  for (let round = 0; round < 4; round++) checks.pass();
  await refused;

  relay.holdBack();
  const another = expectError(connect({ url: relay.url, name: "page" }), "offline");
  for (let round = 0; round < 4; round++) checks.pass();
  await another;
});

test("a client that hangs is disconnected, and one that is only quiet is not", async () => {
  const pings = hold(12_345);
  const strict = await startHub({ times: { offlineAfter, pingEvery: 12_345 } });
  const quiet = await strict.connect("quiet");
  const program = Bun.spawn([process.execPath, `${import.meta.dir}/hanging-client.ts`, strict.url], { stdout: "pipe", stderr: "inherit" });
  endings.push(() => program.kill());
  await program.stdout.getReader().read();
  const states: string[] = [];
  quiet.onConnection((state) => states.push(state));
  // It gives up when none of three has been answered. The quiet client has answered when its next message has arrived.
  for (let round = 0; round < 6; round++) {
    pings.pass();
    await settle(quiet, quiet);
  }
  await until(async () => (await quiet.get("hanging/object:online")) === false);
  expect(program.exitCode).toBeNull();
  expect(states).toEqual([]);
});
