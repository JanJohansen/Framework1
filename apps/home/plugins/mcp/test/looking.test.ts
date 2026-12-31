import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineType, type Client } from "@f1/sdk";
import { light, switchable } from "@home/sdk";
import { runAgents, until, useTool, type RunningAgents } from "./running-mcp.ts";

// What an agent can find out about the home.
let running: RunningAgents;
let folder: string;
let key: string;
let home: Client;

const thermometer = defineType({
  name: "acme.thermometer@1",
  outputs: {
    temperature: { portType: "state", valueType: { type: "number@1", unit: "°C" }, name: "Temperature", description: "In the shade", recording: true },
    mode: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "eco", name: "Saving" }, { value: "full" }] }, recording: true },
    pressed: { portType: "event", valueType: "string@1" },
    note: { portType: "state", valueType: "string@1" },
  },
  inputs: { target: { portType: "state", valueType: { type: "number@1", min: 5, max: 30, unit: "°C" } } },
  calls: { blink: { description: "Shows where it is", arguments: { times: { valueType: "number@1" }, colour: { valueType: "string@1", optional: true } } } },
  config: { token: { valueType: "string@1", secret: true } },
});

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-looking-"));
  running = await runAgents({}, join(folder, "saved.db"));
  key = await running.add("Claude");
  home = await running.connectApproved("acme");
});
afterEach(async () => {
  await running.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const use = (name: string, given: object = {}) => useTool(running.address(), key, name, given);
const settled = () => home.get("nobody/nothing").catch(() => {});
const announceThermometer = () =>
  home.announce("outside", { type: [thermometer], name: "Outside", description: "On the north wall", tags: { room: ["Garden"] }, outputs: { temperature: { value: 20 }, mode: { value: "eco" } }, onInput: { target() {} }, onCall: { blink() {} } });

test("objects are found by their words, type, room and plugin, without what F1 is made of", async () => {
  home.announce("hall", { type: [light, switchable], name: "Ceiling", tags: { room: ["Hall"] }, outputs: { on: { value: true } } });
  home.announce("office", { type: [light], name: "Desk lamp", tags: { room: ["Office"] } });
  announceThermometer();
  await settled();
  expect(await use("find_objects", { type: "light" })).toBe("acme/hall | Ceiling | room Hall | light@1 switchable@1\nacme/office | Desk lamp | room Office | light@1");
  expect(await use("find_objects", { room: "hall" })).toStartWith("acme/hall");
  expect(await use("find_objects", { text: "NORTH outside" })).toStartWith("acme/outside");
  expect(await use("find_objects", { plugin: "acme", limit: 1 })).toContain("There are 2 more");
  expect(await use("find_objects")).not.toContain("type/light@1");
  expect(await use("find_objects", { room: "Attic" })).toBe("Nothing was found. The rooms are: Garden, Hall, Office");
  // The room that the owner has given counts.
  await running.administrator.patch("acme/office", { userTags: { room: ["Attic"] } });
  expect(await use("find_objects", { room: "Attic" })).toStartWith("acme/office");
});

test("an object is read with its values, what they mean, what can be set and asked, and its links", async () => {
  announceThermometer();
  home.announce("lamp", { type: [light], name: "Lamp", onInput: { level(_: unknown) {} } });
  home.announce("link-1", { type: ["link@1"], from: "acme/outside:outputs.temperature", to: "acme/lamp:inputs.level" } as never);
  await settled();
  const text = await use("read_objects", { ids: ["acme/outside", "acme/none"] });
  expect(text).toContain("acme/outside: Outside");
  expect(text).toContain("On the north wall");
  expect(text).toContain("room: Garden");
  expect(text).toMatch(/temperature = 20 °C, since \d{4}-\d\d-\d\d \d\d:\d\d:\d\d \| number °C \| Temperature: In the shade/);
  expect(text).toContain('mode = "eco"');
  expect(text).toContain('one of "eco" (Saving), "full"');
  expect(text).toContain("pressed | event with string");
  expect(text).toContain("note is not known");
  expect(text).toMatch(/target .*number from 5 to 30 °C/);
  expect(text).toContain("blink(times: number, colour?: string)");
  expect(text).toContain("acme/outside:outputs.temperature → acme/lamp:inputs.level");
  expect(text).toContain("acme/none does not exist");
});

test("a secret is never shown, and a long value is cut", async () => {
  const object = announceThermometer();
  await settled();
  await running.administrator.patch("acme/outside", { config: { token: "hidden-text" } });
  object.patch({ outputs: { note: { value: "x".repeat(5000) } } });
  await settled();
  const text = await use("read_objects", { ids: ["acme/outside"] });
  expect(text).not.toContain("hidden-text");
  expect(text.length).toBeLessThan(4000);
  expect(text).toContain("5002 characters");
});

test("the history of an output is read with times as F1 writes them", async () => {
  const object = announceThermometer();
  object.patch({ outputs: { temperature: { value: 21.5 }, mode: { value: "full" } } });
  await settled();
  const text = await use("read_history", { id: "acme/outside", output: "temperature" });
  expect(text).toMatch(/\n\d{4}-\d\d-\d\d \d\d:\d\d:\d\d {2}20 °C\n/);
  expect(text).toMatch(/ {2}21.5 °C$/);
  expect(text).toContain(Intl.DateTimeFormat().resolvedOptions().timeZone);
  expect(await use("read_history", { id: "acme/outside", output: "mode" })).toContain('"full"');
});

test("a long history is made shorter, and one that is not recorded says so", async () => {
  const object = announceThermometer();
  for (let value = 0; value < 60; value++) {
    object.patch({ outputs: { temperature: { value } } });
    await Bun.sleep(2);
  }
  await until(async () => (await running.administrator.get("acme/outside:outputs.temperature.value")) === 59);
  const text = await use("read_history", { id: "acme/outside", output: "temperature", most: 10, hours: 1 });
  expect(text).toMatch(/average [\d.]+ °C, from \d °C to 59 °C/);
  expect(text.split("\n").length).toBeLessThan(15);
  expect(await use("read_history", { id: "acme/outside", output: "note" })).toContain("not recorded");
});

test("a time that is written wrongly, and an argument that does not exist, say what is right", async () => {
  announceThermometer();
  await settled();
  expect(use("read_history", { id: "acme/outside", output: "temperature", from: "yesterday" })).rejects.toThrow("2026-12-26 14:05");
  expect(use("read_history", { id: "acme/outside", output: "temperature", from: "2026-02-31" })).rejects.toThrow("2026-12-26 14:05");
  for (const from of ["2026-13-05", "2026-00-05", "2026-01-05 10:00:99", "2026-01-05 24:00"]) expect(use("read_history", { id: "acme/outside", output: "temperature", from })).rejects.toThrow("2026-12-26 14:05");
  expect(use("find_objects", { rom: "Hall" })).rejects.toThrow();
  const text = await use("read_history", { id: "acme/outside", output: "temperature", from: "2026-01-01", to: "2026-01-02 08:00" });
  expect(text).toContain("2026-01-01 00:00 – 2026-01-02 08:00");
});

test("an agent sees which ports are streams, and what is in them", async () => {
  const sound = { portType: "stream", valueType: { type: "audio@1", formats: [{ audio: "pcm-s16", sampleRate: 16000, channels: 1 }] } } as const;
  home.announce("phone", { type: ["acme.phone@1"], name: "Phone", definition: { inputs: { speaker: sound, mixer: { ...sound, severalSenders: true } }, outputs: { microphone: sound } }, onStreamInput: { speaker() {}, mixer() {} }, onStreamOutput: { microphone() {} } } as never);
  await settled();
  const text = await use("read_objects", { ids: ["acme/phone"] });
  expect(text).toContain("microphone | stream of audio as pcm-s16, 16 kHz, mono");
  expect(text).toContain("Inputs that take a stream, through a link:\n- speaker | audio as pcm-s16, 16 kHz, mono\n- mixer | audio as pcm-s16, 16 kHz, mono, accepts several senders");
  expect(text).not.toContain("which can be set");
});
