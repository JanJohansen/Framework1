import { afterEach, beforeEach, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { soundOf, startTestSpeech, textIn, until, type RunningSpeech } from "./running-speech.ts";

// A voice is made of a recording, and is there after a restart.
let speech: RunningSpeech;
beforeEach(async () => void (speech = await startTestSpeech()));
afterEach(() => speech.stop());

const studio = (name: string, given?: Record<string, unknown>) => speech.call(`speech/studio:calls.${name}`, given);
const failure = (promise: Promise<unknown>) => promise.then(() => "nothing", (error: Error) => error.message);
const said = soundOf("This is how I speak. ", 5);
async function record(sound = said) {
  const recording = (await studio("record")) as string;
  await speech.send(recording, sound);
  return recording;
}
async function makeVoice(name = "Anna Ø", more: object = {}) {
  const recording = await record();
  await studio("prepare", { recording });
  return (await studio("saveVoice", { recording, name, text: "I speak", language: "en", usesCleaned: false, ...more })) as string;
}
const speak = async (given: object) => textIn(await speech.receive(await studio("speak", { model: "voxcpm", text: "Hi", ...given })));

test("a recording is cleaned and written, and can be heard and tried before it is saved", async () => {
  const recording = await record();
  const prepared = await studio("prepare", { recording });
  expect(prepared).toMatchObject({ isCleaned: true, problems: [] });
  expect(prepared.text).toStartWith("This is how I speak.");
  expect(prepared.seconds).toBeCloseTo(5, 1);
  expect((await speech.receive(await studio("play", { recording, cleaned: false }))).length).toBe(said.length);
  const cleaned = await studio("play", { recording, cleaned: true });
  expect(cleaned.sampleRate).toBe(12000);
  expect((await speech.receive(cleaned)).length).toBe(said.length / 2);
  expect(await speak({ recording, recordingText: "I speak" })).toBe("<I speak>Hi");
});

test("a voice is saved with a name that becomes its ID, and speaks", async () => {
  const voice = await makeVoice();
  expect(voice).toBe("speech/voice/anna-oe");
  expect(await speech.object(voice)).toMatchObject({ name: "Anna Ø", persist: true, outputs: { text: { value: "I speak" }, language: { value: "en" }, usesCleaned: { value: false }, isElsewhere: { value: false } } });
  expect(await speak({ voice })).toBe("<I speak>Hi");
  expect(await makeVoice()).toBe("speech/voice/anna-oe-2");
  expect(await failure(speak({ voice: "speech/voice/nobody" }))).toContain('no voice "speech/voice/nobody"');
});

test("a voice is there after a restart, with its recordings, and is changed and removed", async () => {
  const voice = await makeVoice();
  await speech.restart();
  expect(await speak({ voice })).toBe("<I speak>Hi");
  await speech.call(`${voice}:calls.change`, { name: "Anna", text: "I talk", usesCleaned: true });
  expect(await speech.object(voice)).toMatchObject({ name: "Anna", outputs: { text: { value: "I talk" }, usesCleaned: { value: true } } });
  expect(await speak({ voice })).toBe("<I talk>Hi");
  expect((await studio("play", { voice, cleaned: true })).sampleRate).toBe(12000);
  await speech.call(`${voice}:calls.remove`);
  expect(await failure(speech.object(voice))).not.toBe("nothing");
  await until(async () => (await readdir(join(speech.folder, "voices"))).length === 0);
});

test("a recording that does not suit a voice is refused, with the reason", async () => {
  const short = await record(soundOf("Hello"));
  expect((await studio("prepare", { recording: short })).problems[0]).toContain("from 3 to 30 seconds");
  const facts = { name: "Short", text: "Hello", language: "en", usesCleaned: false };
  expect(await failure(studio("saveVoice", { recording: short, ...facts }))).toContain("3 to 30 seconds");
  const recording = await record();
  await studio("prepare", { recording });
  expect(await failure(studio("saveVoice", { recording, ...facts, text: " " }))).toContain("text of the recording is missing");
  expect(await failure(studio("saveVoice", { recording, ...facts, name: " " }))).toContain("must have a name");
  // It can still be saved after that.
  expect(await studio("saveVoice", { recording, ...facts })).toBe("speech/voice/short");
});

test("without the models that clean and hear, the user is told and writes the text", async () => {
  speech.runtime.installed.clear();
  await speech.restart();
  const recording = await record();
  const { text, isCleaned, problems } = await studio("prepare", { recording });
  expect([text, isCleaned]).toEqual(["", false]);
  expect(problems.join(" ")).toMatch(/DPDFNet is not installed.*Write the text yourself. Parakeet v3 is not installed/);
});

test("only an administrator makes voices", async () => {
  const guest = await speech.hub.connect("guest");
  expect(await failure(guest.call("speech/studio:calls.record"))).toContain("administrator");
});
