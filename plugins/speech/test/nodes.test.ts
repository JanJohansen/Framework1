import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Client, IncomingStream } from "@f1/sdk";
import { startTestSpeech, textIn, until, type RunningSpeech } from "./running-speech.ts";

// What flows use: text to speech, speech to text and snippets.
let speech: RunningSpeech;
let browser: Client;
beforeEach(async () => {
  speech = await startTestSpeech();
  browser = speech.browser;
});
afterEach(() => speech.stop());

const studio = (name: string, given: Record<string, unknown>) => speech.call(`speech/studio:calls.${name}`, given) as Promise<string>;
const receive = (id: string) => browser.receiveStream(`${id}:outputs.audio`);
/** All that is said, with a mark at each end. */
function follow(stream: IncomingStream, onData: (data: Uint8Array) => unknown = () => {}): string[] {
  const got: string[] = [];
  let pieces: Uint8Array[] = [];
  stream.onPiece(({ data, isEnd }) => {
    onData(data);
    pieces.push(data);
    if (!isEnd) return;
    got.push(textIn(Buffer.concat(pieces), 48000));
    pieces = [];
  });
  return got;
}
async function eventsOf(id: string, event: string): Promise<unknown[]> {
  const got: unknown[] = [];
  const subscription = browser.subscribe(`${id}:outputs.${event}`);
  subscription.onEvent(({ data }) => got.push(data));
  await subscription.ready;
  return got;
}

test("a text to speech says one text after the other, in the sound that every link takes", async () => {
  const voice = await studio("makeTextToSpeech", { name: "Kitchen" });
  expect(voice).toBe("speech/text-to-speech/kitchen");
  const finished = await eventsOf(voice, "finished");
  const stream = await receive(voice);
  expect(stream.format).toEqual({ audio: "pcm-s16", sampleRate: 48000, channels: 1 });
  const said = follow(stream);
  await Promise.all(["Dinner is ready", "Come now"].map((text) => browser.call(`${voice}:calls.say`, { text })));
  await until(() => said.length === 2 && finished.length === 2);
  expect(said).toEqual(["Dinner is ready", "Come now"]);
  await speech.untilIs(voice, "isSpeaking", false);
});

test("a text to speech says it as its inputs tell, and remembers them after a restart", async () => {
  const voice = await studio("makeTextToSpeech", { name: "Kitchen" });
  await browser.patch(voice, { inputs: { style: { value: "whispering" } } });
  await speech.untilIs(voice, "style", "whispering");
  await speech.restart();
  const said = follow(await receive(voice));
  await browser.call(`${voice}:calls.say`, { text: "Good night" });
  await until(() => said.length === 1);
  expect(said).toEqual(["(whispering)Good night"]);
});

test("what is said goes out no faster than it is heard, and stops at once", async () => {
  const voice = await studio("makeTextToSpeech", { name: "Kitchen" });
  const finished = await eventsOf(voice, "finished");
  /** In milliseconds. */
  let received = 0;
  const said = follow(await receive(voice), (data) => (received += data.length / 2 / 48));
  speech.whileWaiting = (time) => until(() => received >= time);
  // Each letter is a thousandth of a second.
  await browser.call(`${voice}:calls.say`, { text: "x".repeat(3000) });
  // The sound and the event go separate ways, so either can come first.
  await until(() => said.length === 1 && finished.length === 1);
  expect(speech.waits.reduce((sum, wait) => sum + wait, 0)).toBeCloseTo(3000, -1);
  expect(said[0]).toHaveLength(3000);
  await browser.call(`${voice}:calls.say`, { text: "wait" });
  await browser.call(`${voice}:calls.say`, { text: "This is never said" });
  await speech.untilIs(voice, "isSpeaking", true);
  await browser.call(`${voice}:calls.stop`);
  await speech.untilIs(voice, "isSpeaking", false);
  await until(() => said.length >= 2);
  expect(said).toHaveLength(2);
  expect(finished).toHaveLength(1);
  expect(await speech.value(voice, "error")).toEqual([]);
});

test("what cannot be said is told on its object, and is gone when it works again", async () => {
  const voice = await studio("makeTextToSpeech", { name: "Kitchen" });
  await browser.call(`${voice}:calls.say`, { text: "Hello" });
  await speech.untilIs(voice, "error", ["Nobody receives the sound. Link it to something that plays it"]);
  follow(await receive(voice));
  await browser.call(`${voice}:calls.say`, { text: "fail" });
  await speech.untilIs(voice, "error", ["There is no room on the graphics card"]);
  await browser.call(`${voice}:calls.say`, { text: "Hello" });
  await speech.untilIs(voice, "error", []);
});

test("what was saved before the types got other names has the new type, and all else as before", async () => {
  const [voice, ear] = [await studio("makeTextToSpeech", { name: "Mouth" }), await studio("makeSpeechToText", { name: "Ear" })];
  for (const [input, value] of Object.entries({ model: "pocket-tts-int8", voice: "speech/voice/anna", style: "cheerful", language: "da" })) await browser.patch(voice, { inputs: { [input]: { value } } });
  await browser.patch(ear, { inputs: { model: { value: "parakeet-v2" } } });
  await speech.untilIs(voice, "language", "da");
  await speech.untilIs(ear, "model", "parakeet-v2");
  const [voiceBefore, earBefore] = [await speech.object(voice), await speech.object(ear)];
  await speech.restart(async () => {
    const before = await speech.hub.connect("speech", { secret: "made-up" });
    for (const [id, type] of [[voice, "speech.speaker@1"], [ear, "speech.listener@1"]] as const) await before.patch(id, { type: [type] });
    before.close();
  });
  for (const [id, type, before] of [[voice, "speech.text-to-speech@1", voiceBefore], [ear, "speech.speech-to-text@1", earBefore]] as const) {
    const now = await speech.object(id);
    expect(now.type).toEqual([type]);
    expect(now.name).toBe(before.name!);
    for (const output of ["model", "voice", "style", "language"]) expect(now.outputs[output]?.value).toEqual(before.outputs[output]?.value);
  }
  for (const type of ["speech.speaker@1", "speech.listener@1"]) expect(Object.keys(await browser.get({ type } as never))).toEqual([]);
});

test("text becomes speech and then the same text again, across a link", async () => {
  const [voice, ear] = [await studio("makeTextToSpeech", { name: "Mouth" }), await studio("makeSpeechToText", { name: "Ear" })];
  const heard = await eventsOf(ear, "heard");
  browser.announce("link", { type: ["link@1"], from: `${voice}:outputs.audio`, to: `${ear}:inputs.audio` });
  await until(async () => (await browser.get(`${browser.name}/link`) as { outputs?: { value?: { value?: unknown } } }).outputs?.value?.value === true);
  const text = "The washing machine is done, and somebody has left the garage door open. ".repeat(4).trim();
  await browser.call(`${voice}:calls.say`, { text });
  await browser.call(`${voice}:calls.say`, { text: "Is anybody home? ".repeat(15).trim() });
  await until(() => heard.length === 2);
  expect(heard).toEqual([text, "Is anybody home? ".repeat(15).trim()]);
  await speech.untilIs(ear, "isListening", false);
});

test("a short press on the button is not speech", async () => {
  const ear = await studio("makeSpeechToText", { name: "Ear" });
  const heard = await eventsOf(ear, "heard");
  const stream = await browser.sendStream(`${ear}:inputs.audio`, [{ audio: "pcm-s16", sampleRate: 16000, channels: 1 }]);
  stream.send(new Uint8Array(1000), { isEnd: true });
  stream.send(new Uint8Array(16000), { isEnd: true });
  await until(() => heard.length === 1);
  expect(heard).toHaveLength(1);
});

test("a snippet says its text, and is changed and removed", async () => {
  const snippet = await studio("makeSnippet", { name: "Washing done", text: "The washing is done", model: "voxcpm", style: "cheerful" });
  expect(snippet).toBe("speech/snippet/washing-done");
  const stream = await receive(snippet);
  const said = follow(stream);
  await browser.call(`${snippet}:calls.say`);
  await until(() => said.length === 1);
  await browser.call(`${snippet}:calls.change`, { name: "Washing", text: "Done", model: "voxcpm" });
  await browser.call(`${snippet}:calls.say`);
  await until(() => said.length === 2);
  expect(said).toEqual(["(cheerful)The washing is done", "Done"]);
  await speech.restart();
  expect(await speech.object(snippet)).toMatchObject({ name: "Washing", outputs: { text: { value: "Done" }, style: { value: "" } } });
  await browser.call(`${snippet}:calls.remove`);
  expect(await browser.get(snippet).then(() => "there", () => "gone")).toBe("gone");
});

test("a text to speech and a speech to text tell the state of their model, also when it is changed elsewhere", async () => {
  const voice = await studio("makeTextToSpeech", { name: "Kitchen" });
  const listener = await studio("makeSpeechToText", { name: "Hall" });
  expect(await speech.value(voice, "modelState")).toBe("installed");
  expect(await speech.value(listener, "modelState")).toBe("installed");
  await browser.call("speech/voxcpm:calls.load");
  await speech.untilIs(voice, "modelState", "ready");
  expect(await speech.value(listener, "modelState")).toBe("installed");
  await browser.call("speech/voxcpm:calls.unload");
  await speech.untilIs(voice, "modelState", "installed");
  await browser.patch(voice, { inputs: { model: { value: "omnivoice" } } });
  await speech.untilIs(voice, "modelState", "not-installed");
});

test("the model of a text to speech and a speech to text is loaded before it is used", async () => {
  const voice = await studio("makeTextToSpeech", { name: "Kitchen" });
  const listener = await studio("makeSpeechToText", { name: "Hall" });
  const states: unknown[] = [];
  const subscription = browser.subscribe(`${voice}:outputs.modelState`);
  subscription.onChange(() => states.push((subscription.data as { value?: unknown } | undefined)?.value));
  await subscription.ready;
  await browser.call(`${voice}:calls.loadModel`);
  await speech.untilIs(voice, "modelState", "ready");
  await until(() => states.at(-1) === "ready");
  expect(states).toContain("loading");
  await browser.call(`${listener}:calls.loadModel`);
  await speech.untilIs(listener, "modelState", "ready");
  expect(await speech.value("speech/parakeet-v3", "state")).toBe("ready");
});

test("a model that cannot be loaded, without another in the list, is told on the object that asked for it", async () => {
  await browser.patch("speech/settings", { config: { speakingModels: [] } });
  const voice = await studio("makeTextToSpeech", { name: "Kitchen" });
  await browser.patch(voice, { inputs: { model: { value: "omnivoice" } } });
  await speech.untilIs(voice, "modelState", "not-installed");
  expect(await browser.call(`${voice}:calls.loadModel`).then(() => "nothing", (error: Error) => error.message)).toContain("OmniVoice is not installed");
  expect((await speech.value(voice, "error")) as string[]).toEqual([expect.stringContaining("OmniVoice is not installed")]);
  await browser.patch(voice, { inputs: { model: { value: "voxcpm" } } });
  await browser.call(`${voice}:calls.loadModel`);
  await speech.untilIs(voice, "error", []);
});
