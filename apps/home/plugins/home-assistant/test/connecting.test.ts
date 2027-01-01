import { afterEach, beforeEach, expect, spyOn, test, type Mock } from "bun:test";
import type { Client } from "@f1/sdk";
import { holdTimers, startTestHub, type TestHub } from "@f1/test-hub";
import { connectToHomeAssistant } from "../src/plugin-server/home-assistant-connection.ts";
import { startPluginServer, type PluginServer, type PluginTimes } from "../src/plugin-server/plugin-server.ts";
import { readSettings } from "../src/plugin-server/settings.ts";
import { startFakeHomeAssistant, type FakeHomeAssistant } from "./fake-home-assistant.ts";
import { deviceIdFor, shortTimes, withDeviceForEachEntity } from "./running-plugin.ts";
import { waitUntil } from "./wait-until.ts";

let home: FakeHomeAssistant;
let hub: TestHub;
let f1: Client;
let plugin: PluginServer | undefined;
let consoles: Mock<(...texts: unknown[]) => void>[];
let written: string[];

beforeEach(async () => {
  home = startFakeHomeAssistant(withDeviceForEachEntity({ entities: { "light.reading_lamp": { state: "on", attributes: { friendly_name: "Lamp" }, changed: 1700000000 } } }));
  hub = await startTestHub({ plugins: ["home-assistant"] });
  f1 = await hub.connect("home-assistant");
  written = [];
  consoles = (["log", "info", "warn", "error", "debug"] as const).map((method) => {
    return spyOn(console, method).mockImplementation((...texts: unknown[]) => void written.push(texts.map(String).join(" ")));
  });
});

afterEach(async () => {
  for (const spy of consoles) spy.mockRestore();
  plugin?.stop();
  await home.stop();
  await hub.stop();
});

async function messageOf(failing: Promise<unknown>): Promise<string> {
  return failing.then(
    () => "It did not fail",
    (error: Error) => error.message,
  );
}

/** Starts the plugin, and returns how to wait for what it says on its own object. */
async function start({ times = shortTimes, ...settings }: { address?: string; token?: string; times?: Partial<PluginTimes> } = {}) {
  plugin?.stop();
  await hub.configure("home-assistant/connection", { address: home.address, token: home.token, ...settings });
  plugin = startPluginServer({ f1, times });
  const browser = await hub.connect("browser-1");
  const error = browser.subscribe("plugin/home-assistant:outputs.error.value");
  await error.ready;
  return (condition: (text: string) => boolean) => waitUntil(() => condition(String(error.data)));
}

test("the plugin says which of the address and the token is missing", () => {
  const address = "http://homeassistant.local:8123";
  expect(readSettings({ address: ` ${address} `, token: "secret\n" })).toEqual({ address, token: "secret" });
  expect(() => readSettings({ token: "secret" })).toThrow(/^The address of Home Assistant is missing/);
  expect(() => readSettings({ address, token: "" })).toThrow(/^The token of Home Assistant is missing/);
  expect(() => readSettings({})).toThrow(/^The address and the token of Home Assistant are missing/);
});

test("every command and service that is not on the list is refused, and never sent", async () => {
  const connection = await connectToHomeAssistant({ address: home.address, token: home.token, onEnd: () => {} });
  const others = ["call_service", "config/entity_registry/update", "config/device_registry/remove_config_entry", "fire_event", "auth/long_lived_access_token"];
  for (const command of others) expect(await messageOf(connection.command(command))).toContain("was not sent");
  const lamp = "light.reading_lamp";
  const calls = [
    ["homeassistant.restart", lamp],
    ["homeassistant.turn_off", lamp],
    ["light.toggle", lamp],
    ["lock.unlock", "lock.front_door"],
    // Each command must be about one lamp. Home Assistant takes "all" as everything there is.
    ["light.turn_off", "all"],
    ["light.turn_off", ""],
    ["light.turn_off", "light."],
    ["light.turn_off", "light.reading_lamp,light.other"],
    ["light.turn_off", "switch.freezer"],
    ["light.turn_off", [lamp, "light.other"]],
  ] as [string, string][];
  for (const [service, entityId] of calls) expect(await messageOf(connection.callService(service, entityId))).toContain("was not sent");
  await connection.command("config/area_registry/list");
  expect(home.received).toEqual(["auth", "config/area_registry/list"]);
  await connection.callService("light.turn_off", lamp);
  expect(home.calls).toEqual([{ service: "light.turn_off", entityId: lamp }]);
  connection.close();
});

test("the plugin says on its own object why it cannot connect, and keeps trying", async () => {
  home.goDown();
  const { host } = new URL(home.address);
  const pluginSays = await start();
  await pluginSays((text) => text === `No answer from ${host}`);
  expect(written).toEqual([`Home Assistant plugin: No answer from ${host}`]);
  home.comeBack();
  await plugin!.ready;
  await pluginSays((text) => text === "");
  expect(await f1.get(`home-assistant/device/${deviceIdFor("light.reading_lamp")}:outputs.${"on"}.value`)).toBe(true);
});

test("settings that cannot work are not tried again, since Home Assistant can shut out who fails to log in", async () => {
  await (await start({ token: "wrong" }))((text) => text.includes("did not accept the token"));
  await Bun.sleep(30);
  expect(home.received).toEqual(["auth"]);
  await (await start({ address: "homeassistant" }))((text) => text.includes("is not an address"));
});

test("the plugin connects again as soon as its settings are changed, and stops when they are taken away", async () => {
  const lamp = `home-assistant/device/${deviceIdFor("light.reading_lamp")}` as const;
  const pluginSays = await start({ token: "wrong" });
  await pluginSays((text) => text.includes("did not accept the token"));
  await hub.configure("home-assistant/connection", { token: home.token });
  await plugin!.ready;
  await pluginSays((text) => text === "");
  await hub.configure("home-assistant/connection", { token: null });
  await pluginSays((text) => text.startsWith("The token of Home Assistant is missing"));
  // The device stays, and says that nobody knows how it is.
  expect(String(await f1.get(`${lamp}:outputs.error.value`))).toContain("No connection");
  const asked = home.received.length;
  await Bun.sleep(30);
  expect(home.received).toHaveLength(asked);
});

test("another Home Assistant takes the place of the one before, whose devices are removed", async () => {
  const other = startFakeHomeAssistant(withDeviceForEachEntity({ entities: { "light.ceiling": { state: "on", attributes: {}, changed: 1700000000 } } }));
  try {
    await start();
    await plugin!.ready;
    const devices = (await hub.connect("browser-3")).subscribe({ type: "device@1" });
    await waitUntil(() => Object.keys(devices.data ?? {}).length === 1);
    await hub.configure("home-assistant/connection", { address: other.address, token: other.token });
    const ceiling = `home-assistant/device/${deviceIdFor("light.ceiling")}`;
    await waitUntil(() => Bun.deepEquals(Object.keys(devices.data ?? {}), [ceiling]));
    // The one before is not listened to any longer.
    home.disconnect();
    await Bun.sleep(30);
    expect(home.received.filter((type) => type === "auth")).toHaveLength(1);
    expect(await f1.get("plugin/home-assistant:outputs.error.value")).toEqual([]);
  } finally {
    await other.stop();
  }
});

test("the plugin tries again after 1, 2 and 4 seconds and so on, up to once a minute", async () => {
  const pauses: number[] = [];
  const realSetTimeout = globalThis.setTimeout;
  const answerWithin = 12_345;
  /** How long the hub waits before it saves values, such as when a client was last connected. */
  const lateSaving = 5000;
  const waiting = spyOn(globalThis, "setTimeout").mockImplementation(((run: () => void, pause: number) => {
    if (pause === answerWithin || pause === lateSaving) return realSetTimeout(run, pause);
    pauses.push(pause);
    return realSetTimeout(run, 0);
  }) as typeof setTimeout);
  try {
    home.goDown();
    await start({ times: { answerWithin } });
    await waitUntil(() => pauses.length >= 8);
    expect(pauses.slice(0, 8)).toEqual([1000, 2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000]);
    home.comeBack();
    await plugin!.ready;
    pauses.length = 0;
    home.disconnect();
    await waitUntil(() => pauses.length > 0);
    expect(pauses[0]).toBe(1000);
  } finally {
    waiting.mockRestore();
  }
});

test("a Home Assistant that has stopped answering counts as a lost connection", async () => {
  const pingEvery = 12_345;
  const pings = holdTimers(pingEvery);
  const pluginSays = await start({ times: { ...shortTimes, pingEvery } });
  await plugin!.ready;
  const lamp = `home-assistant/device/${deviceIdFor("light.reading_lamp")}:outputs.on.value` as const;
  // It answers the pings, so the connection is not lost.
  for (let count = 1; count <= 3; count++) {
    pings.pass();
    await waitUntil(() => home.received.filter((type) => type === "ping").length === count);
    // What Home Assistant says next arrives after its answer to the ping.
    home.change("light.reading_lamp", { state: count % 2 ? "off" : "on" });
    while ((await f1.get(lamp)) !== (count % 2 === 0)) await Bun.sleep(1);
  }
  expect(home.received.filter((type) => type === "auth")).toHaveLength(1);
  home.freeze();
  pings.pass();
  pings.pass();
  pings.release();
  await pluginSays((text) => text.startsWith("No answer from"));
});

test("a Home Assistant that never answers is given up after a while", async () => {
  home.freeze();
  const pluginSays = await start({ times: { ...shortTimes, answerWithin: 20 } });
  await pluginSays((text) => text.startsWith("No answer from"));
});

test("the token never appears in a log, an object or an error", async () => {
  const { token, address } = home;
  const seen: unknown[] = [];
  const browser = await hub.connect("browser-2");
  browser.subscribe("plugin/home-assistant").onChange((object) => seen.push(object));
  // The fake repeats the token in its refusal, which a real one could do too.
  await (await start({ token: `${token}-wrong` }))((text) => text.includes("did not accept"));
  // A token that has been pasted in the wrong place.
  await (await start({ address: token }))((text) => text.includes("not an address"));
  await (await start({ address: `${address}/?token=${token}`, token: "wrong" }))((text) => text.includes("did not accept"));

  const pluginSays = await start();
  await plugin!.ready;
  await pluginSays((text) => text === "");
  home.failWith(`Something about ${token}`);
  home.disconnect();
  await pluginSays((text) => text.includes("Something about"));
  const objects = Object.keys(await f1.get({ online: true }));
  for (const id of objects) seen.push(await f1.get(id));
  expect(objects).toContain(`home-assistant/device/${deviceIdFor("light.reading_lamp")}`);
  expect(JSON.stringify([written, seen])).not.toContain(token);
  expect(JSON.stringify([written, seen])).toContain("Something about");
});

test("the plugin tries again when the contact is lost just before the first states arrive", async () => {
  home.holdFirstStates();
  await start();
  await waitUntil(() => home.received.includes("subscribe_entities"));
  home.disconnect();
  await waitUntil(() => home.received.filter((type) => type === "subscribe_entities").length > 1);
  const lamp = f1.subscribe(`home-assistant/device/${deviceIdFor("light.reading_lamp")}`);
  await waitUntil(() => lamp.data !== undefined);
});
