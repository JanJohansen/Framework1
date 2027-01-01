import { afterEach, expect, test } from "bun:test";
import { soundOf, startTestSpeech, textIn, until, type RunningSpeech } from "./running-speech.ts";

// When a model cannot be used, the next one in the list of the settings is, and one sees which it was and why.
let speech: RunningSpeech;
afterEach(() => speech?.stop());
const all = ["parakeet-v3", "parakeet-v2", "edda", "voxcpm", "omnivoice", "pocket-tts-int8"] as const;
const start = async (installed: readonly (typeof all)[number][] = all) => (speech = await startTestSpeech({ installed: [...installed] }));
const speak = (given: object) => speech.call("speech/studio:calls.speak", { model: "voxcpm", text: "Hello", ...given });
/** Hears all of it, so that the model is let go of. Returns which one it was. */
async function used(given: object) {
  const sound = await speak(given);
  await speech.receive(sound);
  return sound;
}
const failure = (promise: Promise<unknown>) => promise.then(() => "nothing", (error: Error) => error.message);
const full = (title: string) => `${title} needs about 7.5 GB on the graphics card, and only 3.2 GB are free`;
const configure = (config: object) => speech.browser.patch("speech/settings", { config });
async function hear(given: object) {
  const recording = await speech.call("speech/studio:calls.listen");
  await speech.send(recording, soundOf("Hello"));
  return speech.call("speech/studio:calls.hear", { recording, ...given });
}

test("when the graphics card is full, the model that needs none speaks, and the chosen one does again when there is room", async () => {
  await start();
  speech.runtime.fillGraphicsCard(true);
  const sound = await speak({});
  expect(sound).toMatchObject({ model: "pocket-tts-int8", fallbackReason: `${full("VoxCPM2")}. ${full("OmniVoice")}` });
  expect(textIn(await speech.receive(sound))).toBe("Hello");
  speech.runtime.fillGraphicsCard(false);
  const next = await speak({});
  expect(next.model).toBe("voxcpm");
  expect(next.fallbackReason).toBeUndefined();
});

test("the models are tried in the order of the settings, and one that is not in the list is not", async () => {
  await start();
  expect(await used({ model: "omnivoice" })).toMatchObject({ model: "omnivoice" });
  await speech.call("speech/voxcpm:calls.uninstall");
  expect(await used({})).toMatchObject({ model: "omnivoice", fallbackReason: expect.stringContaining("VoxCPM2 is not installed") });
  await configure({ speakingModels: ["pocket-tts-int8", "omnivoice"] });
  await until(async () => (await used({})).model === "pocket-tts-int8");
  speech.runtime.fillGraphicsCard(true);
  await until(() => speech.call("speech/omnivoice:calls.unload").then(() => true, () => false));
  await configure({ speakingModels: ["voxcpm"] });
  await until(async () => (await failure(speak({ model: "omnivoice" }))) === full("OmniVoice"));
});

test("a model that does not know the language is not used instead, and all reasons are told when none works", async () => {
  await start();
  speech.runtime.fillGraphicsCard(true);
  expect(await failure(speak({ language: "da" }))).toBe(`${full("VoxCPM2")}. ${full("OmniVoice")}`);
});

test("speech is heard by the next model too, in the language that was asked for", async () => {
  await start();
  speech.runtime.fillGraphicsCard(true);
  expect(await hear({ language: "da" })).toEqual({ text: "Hello", model: "parakeet-v3", fallbackReason: full("Edda v0.2") });
  expect(await hear({ language: "en" })).toEqual({ text: "Hello", model: "parakeet-v3" });
  await configure({ hearingModels: ["parakeet-v2", "parakeet-v3"] });
  await until(async () => (await hear({ language: "en" })).model === "parakeet-v2");
});

test("a text to speech and a speech to text show which model was used, and why it is not the chosen one", async () => {
  await start();
  const voice = await speech.call("speech/studio:calls.makeTextToSpeech", { name: "Kitchen" });
  const listener = await speech.call("speech/studio:calls.makeSpeechToText", { name: "Hall" });
  await speech.browser.patch(listener, { inputs: { model: { value: "edda" } } });
  speech.runtime.fillGraphicsCard(true);
  await speech.call(`${voice}:calls.loadModel`);
  await speech.untilIs(voice, "usedModel", "pocket-tts-int8");
  expect(await speech.value(voice, "fallbackReason")).toBe(`${full("VoxCPM2")}. ${full("OmniVoice")}`);
  expect(await speech.value(voice, "error")).toEqual([]);
  await speech.call(`${listener}:calls.loadModel`);
  await speech.untilIs(listener, "usedModel", "parakeet-v3");
  expect(await speech.value(listener, "fallbackReason")).toBe(full("Edda v0.2"));

  speech.runtime.fillGraphicsCard(false);
  await speech.browser.receiveStream(`${voice}:outputs.audio`);
  await speech.call(`${voice}:calls.say`, { text: "Dinner" });
  await speech.untilIs(voice, "usedModel", "voxcpm");
  await speech.untilIs(voice, "fallbackReason", undefined);
});
