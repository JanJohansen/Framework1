import { afterEach, expect, test } from "bun:test";
import { createResampler, joined, writeWav } from "../src/plugin-server/sound.ts";
import { soundOf, startTestSpeech, textIn, until, type RunningSpeech } from "./running-speech.ts";

// Other programs use the models through the interface that OpenAI has for speech.
let speech: RunningSpeech;
afterEach(() => speech?.stop());
const key = "secret";
async function share(options?: Parameters<typeof startTestSpeech>[0]) {
  speech = await startTestSpeech(options);
  const server = Bun.serve({ port: 0, fetch: () => new Response() });
  const { port } = server;
  await server.stop(true);
  await speech.hub.configure("speech/settings", { key, sharePort: port });
  await until(() => speech.sharedPort() !== undefined);
}
const ask = (path: string, options: RequestInit = {}, given = key) => fetch(`http://127.0.0.1:${speech.sharedPort()}/v1${path}`, { ...options, headers: { ...(options.headers as Record<string, string>), authorization: `Bearer ${given}` } });
const speak = (given: object) => ask("/audio/speech", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: "voxcpm", input: "Hi", ...given }) });
function transcribe(file: Uint8Array<ArrayBuffer>, fields: Record<string, string> = {}) {
  const form = new FormData();
  form.set("file", new Blob([file]), "sound.wav");
  for (const [name, value] of Object.entries({ model: "parakeet-v3", ...fields })) form.set(name, value);
  return ask("/audio/transcriptions", { method: "POST", body: form });
}
const errorOf = async (response: Response) => ((await response.json()) as { error: { message: string } }).error.message;

test("the models that can be used are listed, and only for whoever has the key", async () => {
  await share();
  const { object, data } = (await (await ask("/models")).json()) as { object: string; data: { id: string; object: string; owned_by: string }[] };
  expect(object).toBe("list");
  expect(data.map(({ id }) => id)).toEqual(["parakeet-v3", "voxcpm"]);
  expect(data[0]).toMatchObject({ object: "model", owned_by: "f1", task: "hear" });
  const refused = await ask("/models", {}, "wrong");
  expect(refused.status).toBe(401);
  expect(await errorOf(refused)).toContain("key");
});

test("a text is spoken as wav and as pcm, with a voice and a style", async () => {
  await share();
  const recording = await speech.call("speech/studio:calls.record");
  await speech.send(recording, soundOf("I speak like this. ", 4));
  await speech.call("speech/studio:calls.prepare", { recording });
  await speech.call("speech/studio:calls.saveVoice", { recording, name: "Anna", text: "I am Anna", language: "en", usesCleaned: false });
  const wav = await speak({ voice: "anna", instructions: "calm", response_format: "wav" });
  expect(wav.headers.get("content-type")).toBe("audio/wav");
  const file = await wav.bytes();
  expect(new DataView(file.buffer, file.byteOffset).getUint32(24, true)).toBe(24000);
  expect(textIn(file.subarray(44))).toBe("(calm)<I am Anna>Hi");
  expect(textIn(await (await speak({ response_format: "pcm", voice: { id: "anna" } })).bytes())).toBe("<I am Anna>Hi");
});

test("a model that gives all of the sound at once gets a long text in parts, when it has a voice to keep to", async () => {
  await share({ installed: ["omnivoice", "parakeet-v3"] });
  const recording = await speech.call("speech/studio:calls.record");
  await speech.send(recording, soundOf("I speak like this. ", 4));
  await speech.call("speech/studio:calls.saveVoice", { recording, name: "Anna", text: "I", language: "en", usesCleaned: false });
  const [first, rest] = ["This is the first sentence, and it comes soon. ", "This is the second one, and it comes together with the third. That is this one."];
  const say = async (given: object) => textIn(await (await speak({ model: "omnivoice", input: first + rest, response_format: "pcm", ...given })).bytes());
  // The made-up model says the text of the voice before each part.
  expect(await say({ voice: "anna" })).toBe(`<I>${first}<I>${rest}`);
  expect(await say({})).toBe(first + rest);
});

test("a lower sample rate is made from averages, wherever the sound is divided", () => {
  const bytes = (samples: number[]) => new Uint8Array(Int16Array.from(samples).buffer);
  const sound = bytes([10, 20, -100, 100, 7, 9]);
  for (const place of [0, 1, 2, 3, 5, 8]) {
    const change = createResampler(48000, 24000);
    expect(joined([change(sound.subarray(0, place)), change(sound.subarray(place))])).toEqual(bytes([15, 0, 8]));
  }
});

test("mp3 is what a program gets that asks for nothing, and flac is made too", async () => {
  await share();
  const mp3 = await speak({});
  expect(mp3.headers.get("content-type")).toBe("audio/mpeg");
  expect(await mp3.text()).toStartWith("MP3 24000 ");
  const flac = await speak({ response_format: "flac" });
  expect(flac.headers.get("content-type")).toBe("audio/flac");
  expect(await flac.text()).toStartWith("FLAC 24000 ");
});

test("what cannot be done is refused with the reason", async () => {
  await share();
  const refusals: [object, number, string][] = [
    [{ response_format: "opus" }, 400, "mp3, wav, flac and pcm"],
    [{ speed: 1.5 }, 400, "speed"],
    [{ stream_format: "sse" }, 400, "stream_format"],
    [{ input: " " }, 400, "input"],
    [{ model: "tts-1" }, 404, "voxcpm"],
    [{ model: "omnivoice" }, 404, "voxcpm"],
    [{ model: "parakeet-v3" }, 404, "voxcpm"],
    [{ voice: "alloy" }, 404, 'no voice "alloy"'],
  ];
  for (const [given, status, reason] of refusals) {
    const response = await speak(given);
    expect(await errorOf(response)).toContain(reason);
    expect(response.status).toBe(status);
  }
  expect((await ask("/audio/speech", { method: "POST", body: "{" })).status).toBe(400);
  expect((await ask("/images")).status).toBe(404);
  const failed = await speak({ input: "fail" });
  expect(failed.status).toBe(500);
  expect(await errorOf(failed)).toContain("no room on the graphics card");
});

test("speech is written as text, as json or as text only", async () => {
  await share();
  const file = writeWav({ data: soundOf("What time is it"), sampleRate: 24000 });
  expect(await (await transcribe(file)).json()).toEqual({ text: "What time is it" });
  expect(await (await transcribe(file, { response_format: "text" })).text()).toBe("What time is it");
  // Anything but the plainest WAV is read by the program with the models.
  expect(await (await transcribe(new TextEncoder().encode("a file that says: Hello"))).json()).toEqual({ text: "Hello" });
  const unknown = await transcribe(new TextEncoder().encode("nonsense"));
  expect(unknown.status).toBe(400);
  expect(await errorOf(unknown)).toContain("cannot be read");
  for (const [fields, status, reason] of [[{ response_format: "srt" }, 400, "json and text"], [{ model: "whisper-1" }, 404, "parakeet-v3"], [{ stream: "true" }, 400, "stream"]] as const) {
    const response = await transcribe(file, fields as Record<string, string>);
    expect(await errorOf(response)).toContain(reason);
    expect(response.status).toBe(status);
  }
});
