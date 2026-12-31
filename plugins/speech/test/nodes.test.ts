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
function follow(stream: IncomingStream): string[] {
  const got: string[] = [];
  let pieces: Uint8Array[] = [];
  stream.onPiece(({ data, isEnd }) => {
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

test("a speaker says one text after the other, in the sound that every link takes", async () => {
  const speaker = await studio("makeSpeaker", { name: "Kitchen" });
  expect(speaker).toBe("speech/speaker/kitchen");
  const finished = await eventsOf(speaker, "finished");
  const stream = await receive(speaker);
  expect(stream.format).toEqual({ audio: "pcm-s16", sampleRate: 48000, channels: 1 });
  const said = follow(stream);
  await Promise.all(["Dinner is ready", "Come now"].map((text) => browser.call(`${speaker}:calls.say`, { text })));
  await until(() => said.length === 2 && finished.length === 2);
  expect(said).toEqual(["Dinner is ready", "Come now"]);
  await speech.untilIs(speaker, "isSpeaking", false);
});

test("a speaker says it as its inputs tell, and remembers them after a restart", async () => {
  const speaker = await studio("makeSpeaker", { name: "Kitchen" });
  await browser.patch(speaker, { inputs: { style: { value: "whispering" } } });
  await speech.untilIs(speaker, "style", "whispering");
  await speech.restart();
  const said = follow(await receive(speaker));
  await browser.call(`${speaker}:calls.say`, { text: "Good night" });
  await until(() => said.length === 1);
  expect(said).toEqual(["(whispering)Good night"]);
});

test("what is said goes out no faster than it is heard, and stops at once", async () => {
  const speaker = await studio("makeSpeaker", { name: "Kitchen" });
  const finished = await eventsOf(speaker, "finished");
  const said = follow(await receive(speaker));
  // Each letter is a thousandth of a second.
  await browser.call(`${speaker}:calls.say`, { text: "x".repeat(3000) });
  // The sound and the event go separate ways, so either can come first.
  await until(() => said.length === 1 && finished.length === 1);
  expect(speech.waits.reduce((sum, wait) => sum + wait, 0)).toBeCloseTo(3000, -1);
  expect(said[0]).toHaveLength(3000);
  await browser.call(`${speaker}:calls.say`, { text: "wait" });
  await browser.call(`${speaker}:calls.say`, { text: "This is never said" });
  await speech.untilIs(speaker, "isSpeaking", true);
  await browser.call(`${speaker}:calls.stop`);
  await speech.untilIs(speaker, "isSpeaking", false);
  await until(() => said.length >= 2);
  expect(said).toHaveLength(2);
  expect(finished).toHaveLength(1);
  expect(await speech.value(speaker, "error")).toEqual([]);
});

test("what cannot be said is told on the speaker, and is gone when it works again", async () => {
  const speaker = await studio("makeSpeaker", { name: "Kitchen" });
  await browser.call(`${speaker}:calls.say`, { text: "Hello" });
  await speech.untilIs(speaker, "error", ["Nobody receives the sound. Link it to something that plays it"]);
  follow(await receive(speaker));
  await browser.call(`${speaker}:calls.say`, { text: "fail" });
  await speech.untilIs(speaker, "error", ["There is no room on the graphics card"]);
  await browser.call(`${speaker}:calls.say`, { text: "Hello" });
  await speech.untilIs(speaker, "error", []);
});

test("text becomes speech and then the same text again, across a link", async () => {
  const [speaker, listener] = [await studio("makeSpeaker", { name: "Mouth" }), await studio("makeListener", { name: "Ear" })];
  const heard = await eventsOf(listener, "heard");
  browser.announce("link", { type: ["link@1"], from: `${speaker}:outputs.audio`, to: `${listener}:inputs.audio` });
  await until(async () => (await browser.get(`${browser.name}/link`) as { outputs?: { value?: { value?: unknown } } }).outputs?.value?.value === true);
  const text = "The washing machine is done, and somebody has left the garage door open. ".repeat(4).trim();
  await browser.call(`${speaker}:calls.say`, { text });
  await browser.call(`${speaker}:calls.say`, { text: "Is anybody home? ".repeat(15).trim() });
  await until(() => heard.length === 2);
  expect(heard).toEqual([text, "Is anybody home? ".repeat(15).trim()]);
  await speech.untilIs(listener, "isListening", false);
});

test("a short press on the button is not speech", async () => {
  const listener = await studio("makeListener", { name: "Ear" });
  const heard = await eventsOf(listener, "heard");
  const stream = await browser.sendStream(`${listener}:inputs.audio`, [{ audio: "pcm-s16", sampleRate: 16000, channels: 1 }]);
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
