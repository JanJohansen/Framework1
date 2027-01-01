// @plugins audio, flow, speech
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { findUnreadable, waitForEntries, type Page } from "@f1/browser-test";
import { madeUpDevices, untilPlayed } from "@f1/audio/made-up-devices";
import { startTestHome, type TestHome } from "./home.ts";

// The page Speech, with made-up models that say the letters of a text as loudness, so that what is heard can be read. The tests build on each other, as a user does.
let home: TestHome;
let page: Page;
let administrator: Client;
const at = (path: string) => `${home.address}/#/speech/${path}`;
const button = (text: string) => page.click("button", text);
const value = async (id: string, output: string) => ((await administrator.get(id)) as any)?.outputs?.[output]?.value;
const untilHeard = (text: string) => untilPlayed(page, text);
/** Loudness as the made-up models use it, at the sample rate of the page. */
const madeUpSound = (text: string) => [...text].flatMap((letter) => Array<number>(48).fill((letter.charCodeAt(0) * 16) / 32768));

/** Chooses a sound file, as a user does in the window of the browser. */
const chooseSoundFile = (text: string) =>
  page.evaluate(`(() => {
    const samples = Int16Array.from(${JSON.stringify(madeUpSound(text))}, (sample) => sample * 32768), header = new DataView(new ArrayBuffer(44));
    [..."RIFF"].forEach((c, i) => header.setUint8(i, c.charCodeAt(0))); header.setUint32(4, 36 + samples.byteLength, true);
    [..."WAVEfmt "].forEach((c, i) => header.setUint8(8 + i, c.charCodeAt(0))); header.setUint32(16, 16, true); header.setUint16(20, 1, true); header.setUint16(22, 1, true);
    header.setUint32(24, 48000, true); header.setUint32(28, 96000, true); header.setUint16(32, 2, true); header.setUint16(34, 16, true);
    [..."data"].forEach((c, i) => header.setUint8(36 + i, c.charCodeAt(0))); header.setUint32(40, samples.byteLength, true);
    const files = new DataTransfer(); files.items.add(new File([header, samples], "anna.wav", { type: "audio/wav" }));
    const field = document.querySelector("input[type=file]"); field.files = files.files; field.dispatchEvent(new Event("change"));
  })()`);

beforeAll(async () => {
  home = await startTestHome({ withSpeech: true });
  administrator = await home.connectAdministrator();
  while ((await administrator.get("speech/studio:online" as string).catch(() => false)) !== true) await Bun.sleep(5);
  page = await home.openAsAdministrator();
  await waitForEntries(page, 8);
  await page.prepare(madeUpDevices);
  await page.goTo(at("models"));
  await page.reload();
});
afterAll(() => home.stop());

test("a model is installed after its size and licence have been seen", async () => {
  await page.waitFor("article", "OmniVoice");
  await page.click(`[aria-label="Install OmniVoice"]`);
  await page.waitFor("dialog", "CC BY-NC 4.0: not for commercial use");
  await page.waitFor("dialog", "6 GB");
  await page.click("dialog button", "Install");
  await page.waitFor(`[aria-label="Uninstall OmniVoice"]`);
  expect(await value("speech/omnivoice", "state")).toBe("installed");
});

test("the order in which the models are tried is set, and the model that is tried first is used", async () => {
  const list = `[role=group][aria-label="Text to speech models"]`;
  await page.waitFor(`${list} li`, "1. VoxCPM2");
  await page.click(`[aria-label="Try Pocket TTS earlier"]`);
  await page.click(`[aria-label="Do not try OmniVoice"]`);
  await page.waitFor(`${list} li:last-of-type`, "2. Pocket TTS");
  await page.choose(`${list} select`, "OmniVoice");
  await page.waitFor(`${list} li:last-of-type`, "3. OmniVoice");
  await button("Save configuration");
  while (JSON.stringify(((await administrator.get("speech/settings")) as any).config?.speakingModels) !== '["voxcpm","pocket-tts-int8","omnivoice"]') await Bun.sleep(5);
  await page.reload();
  await page.waitFor(`${list} li:last-of-type`, "3. OmniVoice");
});

test("a voice is made from a file, corrected, tried and saved", async () => {
  await page.click("[role=tab]", "Voices");
  await button("New voice");
  await page.waitFor("section", "Only make a voice of somebody else if they have said yes");
  await chooseSoundFile("Hello from Anna. ".repeat(180));
  await page.waitFor("button", "Save voice");
  expect(await page.evaluate(`document.querySelector("textarea.said").value`)).toStartWith("Hello from Anna. Hello");
  await page.type("textarea.said", "Hello from Anna");
  await page.type("input.name", "Anna");
  expect(await page.evaluate(`document.querySelector("input.normalized").checked`)).toBe(true);
  // It can be over quickly, so everything that is shown meanwhile is kept.
  await page.evaluate(`{ window.shown = ""; new MutationObserver(() => (window.shown += document.querySelector("main").innerText)).observe(document.querySelector("main"), { childList: true, subtree: true, characterData: true }); }`);
  await page.click(".try button", "Play");
  await untilHeard("<Hello from Anna>Hello. This is how I sound");
  expect(await page.evaluate("window.shown")).toMatch(/Loading VoxCPM2|Generating/);
  await button("Save voice");
  await page.waitFor("h2", "Anna");
  expect(await page.evaluate("location.hash")).toBe("#/speech/voices:open=voice/anna");
  expect(await value("speech/voice/anna", "text")).toBe("Hello from Anna");
  expect(await value("speech/voice/anna", "isNormalized")).toBe(true);
});

test("a saved voice can be heard, changed and found again by its address", async () => {
  // The made-up sound can only be read with the volume that it was recorded with.
  await page.click("input.normalized");
  await button("Play the original");
  await untilHeard("Hello from Anna. Hello");
  await page.type("input.name", "Anna, calm");
  await button("Save changes");
  await page.waitFor("ul button", "Anna, calm");
  await page.reload();
  await page.waitFor("h2", "Anna, calm");
});

test("a recording from the microphone that is too short says so, and lets go of the microphone", async () => {
  await button("New voice");
  await button("Record");
  await page.waitFor("[role=status]", "Recording");
  await button("Finish");
  await page.waitFor("[role=alert]", "A voice needs from 3 to 30 seconds");
  expect(await page.evaluate("window.microphones")).toBe(0);
  await button("Record again");
});

test("a snippet is saved with its voice and style, and is heard", async () => {
  await page.click("[role=tab]", "Snippets");
  await button("New snippet");
  await page.type("input.name", "Washing done");
  await page.type("textarea.said", "The washing is done");
  await page.choose("select.model", "VoxCPM2");
  await page.choose("select.voice", "Anna, calm");
  await page.type("input.style", "cheerful");
  await button("Save snippet");
  await page.waitFor("h2", "Washing done");
  expect(await value("speech/snippet/washing-done", "style")).toBe("cheerful");
  await button("Play");
  await untilHeard("(cheerful)<Hello from Anna>The washing is done");
});

test("what flows use is made and set on the page", async () => {
  await page.click("[role=tab]", "Flows and agents");
  await button("New text to speech");
  await page.waitFor(`article[aria-label="Text to speech"]`);
  await page.choose(`article[aria-label="Text to speech"] select.voice`, "Anna, calm");
  await button("New speech to text");
  await page.waitFor(`article[aria-label="Speech to text"]`);
  while ((await value("speech/text-to-speech/text-to-speech", "voice")) !== "speech/voice/anna") await Bun.sleep(5);
});

test("the state of the model is seen where it is used, and the model is loaded from there", async () => {
  const model = (await value("speech/text-to-speech/text-to-speech", "model")) as string;
  await administrator.call(`speech/${model}:calls.unload`);
  const article = `article[aria-label="Text to speech"]`;
  await page.waitFor(`${article} .model-state`, "Model not loaded");
  await page.click(`${article} button`, "Load model");
  await page.waitFor(`${article} .model-state`, "Model loaded");
  expect(await value(`speech/${model}`, "state")).toBe("ready");
  await page.waitFor(`article[aria-label="Speech to text"] .model-state`, "Model");
});

test("a browser is a microphone and a speaker by itself, and records only while the button is held", async () => {
  await page.goTo(`${home.address}/#/audio/browser`);
  await page.waitFor("button.hold", "Push to talk");
  const isAtTheTop = `document.querySelector('header button[aria-label="Push to talk"]') !== null`;
  expect(await page.evaluate(isAtTheTop)).toBe(false);
  const [browser] = Object.keys(await administrator.get({ type: "audio.browser@1" }));
  const connect = (from: string, to: string) => administrator.announce(to.replace(/\W/g, "-"), { type: ["link@1"], from, to });
  const links = [connect("speech/text-to-speech/text-to-speech:outputs.audio", `${browser}:inputs.announcement`), connect(`${browser}:outputs.microphone`, "speech/speech-to-text/speech-to-text:inputs.audio")];
  const heard: string[] = [];
  administrator.subscribe("speech/speech-to-text/speech-to-text:outputs.heard").onEvent(({ data }) => heard.push(data as string));

  // A flow uses the microphone now.
  await page.waitFor(`button[aria-label="Push to talk"]`);
  await administrator.call("speech/text-to-speech/text-to-speech:calls.say", { text: "Dinner is ready" });
  await page.waitUntil("the sentence to be heard", "window.readHeard().length > 0");

  expect(await page.evaluate("window.microphones ?? 0")).toBe(0);
  await page.holdMouse("button.hold");
  await page.waitFor("button.hold", "Talking");
  while ((await value("speech/speech-to-text/speech-to-text", "isListening")) !== true) await Bun.sleep(5);
  // What is shorter is taken for a click.
  await page.waitUntil("half a second to be said", "window.recordedSeconds > 0.5");
  await page.letGoOfMouse();
  await page.waitFor("button.hold", "Push to talk");
  while (heard.length === 0) await Bun.sleep(5);
  expect(heard[0]).toContain("aaaa");
  await page.waitUntil("the microphone to be let go of", "window.microphones === 0");
  for (const link of links) link.remove();
  await page.waitUntilGone(`button[aria-label="Push to talk"]`);
});

test("only one tab of a browser has the audio", async () => {
  // Another copy of the page is the same client, as another tab is.
  await page.evaluate(`{ const other = document.createElement("iframe"); other.src = "/?other#/audio/browser"; other.style.width = "900px"; document.body.append(other); }`);
  await page.waitUntil("the other copy to say where the sound is", `document.querySelector("iframe").contentDocument?.body?.innerText.includes("Another tab of this browser has the audio")`);
  await page.waitFor("button.hold", "Push to talk");
  await page.evaluate(`document.querySelector("iframe").remove()`);
});

test("speech is made in the flow editor, among the blocks, and its voice is chosen beside the flow", async () => {
  const flow = (await administrator.call("flow/engine:calls.create", { name: "Dinner" })) as string;
  await page.goTo(`${home.address}/#/${flow}`);
  await page.click(".left-panel [role=tab]", "Blocks");
  const entry = '.left-panel section[aria-label="Audio"] .entry';
  await page.click(entry, "Text to speech");
  await page.waitFor(`[data-node][aria-label="Text to speech 2"]`);
  await page.waitFor(`[data-node][aria-label="Text to speech 2"] [data-port="calls.say"]`);
  await page.waitFor(`[data-node][aria-label="Text to speech 2"] [data-port="outputs.modelState"]`);
  await page.waitFor('.details select.voice option', "Anna, calm");
  await page.choose(".details select.voice", "Anna, calm");
  while ((await value("speech/text-to-speech/text-to-speech-2", "voice")) !== "speech/voice/anna") await Bun.sleep(5);
  await page.waitFor(".details", "Model state");
  await page.waitFor(".details", "Load model");
  // The generic look knows nothing of speech, and has the same choice.
  await page.click(".details button", "Show the generic look");
  await page.waitUntil("the voice to be chosen in the list", `document.querySelector('.details select[aria-label="Voice"]')?.selectedOptions[0]?.text === "Anna, calm"`);
  await page.choose('.details select[aria-label="Voice"]', "The model’s own");
  while ((await value("speech/text-to-speech/text-to-speech-2", "voice")) !== "") await Bun.sleep(5);
  await page.click(entry, "Text to speech");
  await page.waitFor(`[data-node][aria-label="Text to speech 3"]`);
  await page.click(entry, "Speech to text");
  await page.waitFor(`[data-node][aria-label="Speech to text 2"]`);
  await page.click(entry, "This browser");
  await page.waitUntil("the browser in the drawing", `[...document.querySelectorAll("[data-node]")].some((node) => node.ariaLabel.endsWith(", sound"))`);
  await page.type('.left-panel input[type=search]', "text to sp");
  await page.waitUntilGone(entry, "This browser");
  await page.waitFor(entry, "Text to speech");
});

test("somebody who is no administrator sees the voices, and changes nothing", async () => {
  const visitor = await home.openPage();
  await visitor.waitFor("h1", "Waiting for approval");
  await administrator.call(`client/${await visitor.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, {});
  await waitForEntries(visitor, 7);
  await visitor.goTo(at("voices:open=voice/anna"));
  await visitor.waitFor("h2", "Anna, calm");
  await visitor.waitFor("button", "Play");
  for (const text of ["New voice", "Save changes", "Remove"]) await visitor.waitUntilGone("button", text);
  expect(await findUnreadable(visitor)).toEqual([]);
});
