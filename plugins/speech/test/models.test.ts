import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { holdTimers } from "@f1/test-hub";
import { createRuntime, removeReplacedModels } from "../src/plugin-server/environments.ts";
import { catalog, currentModel } from "../src/types/catalog.ts";
import { soundOf, startTestSpeech, textIn, until, type RunningSpeech } from "./running-speech.ts";

// The models are objects that say how they are, and are loaded when they are used.
let speech: RunningSpeech;
afterEach(() => speech?.stop());
const speak = (given: object) => speech.call("speech/studio:calls.speak", { model: "voxcpm", ...given });
const failure = (promise: Promise<unknown>) => promise.then(() => "nothing", (error: Error) => error.message);
const minutes = (count: number) => count * 60_000;

test("a model says whether it is installed, and is installed when an administrator asks for it", async () => {
  speech = await startTestSpeech({ installed: [] });
  expect(await speech.object("speech/omnivoice")).toMatchObject({ name: "OmniVoice", outputs: { state: { value: "not-installed" } } });
  expect(await failure(speak({ text: "Hello" }))).toBe("VoxCPM2 is not installed. A developer installs it on the page Speech");
  await speech.call("speech/omnivoice:calls.install");
  await speech.untilIs("speech/omnivoice", "state", "installed");
  expect(await speech.value("speech/omnivoice", "progress")).toBeUndefined();
  const guest = await speech.hub.connect("guest");
  expect(await failure(guest.call("speech/voxcpm:calls.install"))).toContain("needs the access level");
});

test("an installation that fails says why, and can be tried again", async () => {
  speech = await startTestSpeech({ installed: [] });
  speech.runtime.fails = true;
  await speech.call("speech/voxcpm:calls.install");
  await speech.untilIs("speech/voxcpm", "error", ["It could not be installed: The disk is full"]);
  expect(await speech.value("speech/voxcpm", "state")).toBe("not-installed");
  speech.runtime.fails = false;
  await speech.call("speech/voxcpm:calls.install");
  await speech.untilIs("speech/voxcpm", "state", "installed");
  expect(await speech.value("speech/voxcpm", "error")).toEqual([]);
});

test("a second installation of the same model is refused, and another waits for its turn", async () => {
  speech = await startTestSpeech({ installed: ["voxcpm"] });
  expect(await failure(speech.call("speech/voxcpm:calls.install"))).toContain("installed already");
  await Promise.all([speech.call("speech/omnivoice:calls.install"), speech.call("speech/pocket-tts-int8:calls.install")]);
  await speech.untilIs("speech/omnivoice", "state", "installed");
  await speech.untilIs("speech/pocket-tts-int8", "state", "installed");
});

test("a model is loaded by its first use, and unloaded when nobody has used it for a while", async () => {
  speech = await startTestSpeech();
  const timers = holdTimers(minutes(10));
  try {
    expect(await speech.value("speech/voxcpm", "state")).toBe("installed");
    expect(textIn(await speech.receive(await speak({ text: "Hello there" })))).toBe("Hello there");
    expect(await speech.value("speech/voxcpm", "state")).toBe("ready");
    await until(() => timers.waiting > 0);
    timers.pass();
    await speech.untilIs("speech/voxcpm", "state", "installed");
    expect(textIn(await speech.receive(await speak({ text: "Again" })))).toBe("Again");
  } finally {
    timers.release();
  }
});

test("what is wrong with a model is told, also when its program ends", async () => {
  speech = await startTestSpeech();
  expect(await failure(speak({ text: "fail" }))).toContain("There is no room on the graphics card");
  expect(await failure(speak({ text: "crash" }))).toContain("Something is very wrong");
  await speech.untilIs("speech/voxcpm", "state", "installed");
  expect(textIn(await speech.receive(await speak({ text: "It works" })))).toBe("It works");
});

test("a style is only for a model that follows it, and a language only for one that knows it", async () => {
  speech = await startTestSpeech({ installed: ["voxcpm", "omnivoice", "pocket-tts-int8"] });
  expect(textIn(await speech.receive(await speak({ text: "Hi", style: "cheerful" })))).toBe("(cheerful)Hi");
  expect(textIn(await speech.receive(await speak({ text: "Hi", style: "cheerful", model: "omnivoice" })))).toBe("Hi");
  expect(await failure(speak({ text: "Hej", language: "da", model: "pocket-tts-int8" }))).toContain("Pocket TTS speaks only English");
});

test("what was saved with a model that is gone uses the one that replaced it, and the old files are removed", async () => {
  speech = await startTestSpeech({ installed: ["pocket-tts-int8"] });
  // As it was saved when there was a version with 32 bits.
  expect(currentModel("pocket-tts")).toBe("pocket-tts-int8");
  expect(currentModel("voxcpm")).toBe("voxcpm");
  const [old, mark, kept] = ["models/pocket-tts/decoder.onnx", "installed/pocket-tts.json", "models/pocket-tts-int8/decoder.onnx"].map((path) => Bun.file(join(speech.folder, path)));
  for (const file of [old!, mark!, kept!]) await Bun.write(file, "x");
  await removeReplacedModels(speech.folder);
  expect(await Promise.all([old!, mark!, kept!].map((file) => file.exists()))).toEqual([false, false, true]);
});

test("the program of an environment is told all of its models, and removing one leaves the others", async () => {
  const folder = await mkdtemp(join(tmpdir(), "f1-runtime-"));
  try {
    const runtime = createRuntime(folder);
    for (const { id } of catalog) {
      const given = JSON.parse(runtime.serverOf(runtime.environmentOf(id)).command.at(-1)!);
      expect(given[id]).toMatchObject({ engine: expect.any(String) });
    }
    await Promise.all(["parakeet-v3", "pocket-tts-int8"].map((id) => Bun.write(join(folder, "models", id, "decoder.onnx"), "x")));
    await runtime.uninstall("pocket-tts-int8");
    expect(await Bun.file(join(folder, "models", "parakeet-v3", "decoder.onnx")).exists()).toBe(true);
    expect(await Bun.file(join(folder, "models", "pocket-tts-int8", "decoder.onnx")).exists()).toBe(false);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("Danish is heard by the model that is made for it, and English never is", async () => {
  speech = await startTestSpeech({ installed: ["parakeet-v3", "edda"] });
  const used = async (language?: string) => {
    const recording = await speech.call("speech/studio:calls.listen");
    await speech.send(recording, soundOf("Hej"));
    await speech.call("speech/studio:calls.hear", { recording, ...(language && { language }) });
    const ready = [];
    for (const model of ["parakeet-v3", "edda"]) {
      if ((await speech.value(`speech/${model}`, "state")) !== "ready") continue;
      ready.push(model);
      await speech.call(`speech/${model}:calls.unload`);
    }
    return ready;
  };
  expect(await used("da")).toEqual(["edda"]);
  expect(await used("en")).toEqual(["parakeet-v3"]);
  expect(await used("de")).toEqual(["parakeet-v3"]);
  expect(await used()).toEqual(["parakeet-v3"]);
});

test("what the page has heard is written and then forgotten", async () => {
  speech = await startTestSpeech();
  const recording = await speech.call("speech/studio:calls.listen");
  await speech.send(recording, soundOf("What time is it"));
  expect(await speech.call("speech/studio:calls.hear", { recording })).toEqual({ text: "What time is it", model: "parakeet-v3" });
  expect(await failure(speech.call("speech/studio:calls.hear", { recording }))).toContain("not there any more");
  expect(await failure(speech.send("made-up", soundOf("x")))).toContain("must be asked for first");
});
