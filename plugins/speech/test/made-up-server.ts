import { existsSync } from "node:fs";
import { describedModel } from "../src/types/catalog.ts";

/**
 * Talks as `python/server.py` does, with models that are made up. What is said is the text itself, with each letter as some samples, so that what hears it can
 * give the text back. A voice and a style are said too. Some texts do something special: "fail" fails, "crash" ends the program, and "wait" makes a sound and then
 * nothing more until it is cancelled. While the file that the first argument names is there, the graphics card is full.
 */
const samplesPerLetter = 24;
const rate = 24000;

const encoder = new TextEncoder();
function answer(request: number, fields: object, data: Uint8Array = new Uint8Array()) {
  process.stdout.write(encoder.encode(`${JSON.stringify({ request, bytes: data.length, ...fields })}\n`));
  if (data.length > 0) process.stdout.write(data);
}

function say(text: string): Uint8Array {
  const samples = new Int16Array(text.length * samplesPerLetter);
  [...text].forEach((letter, place) => samples.fill(letter.charCodeAt(0) * 16, place * samplesPerLetter, (place + 1) * samplesPerLetter));
  return new Uint8Array(samples.buffer);
}

function hear(data: Uint8Array, sampleRate: number): string {
  const samples = new Int16Array(data.slice().buffer);
  const length = (samplesPerLetter * sampleRate) / rate;
  return Array.from({ length: Math.round(samples.length / length) }, (_, place) => String.fromCharCode(Math.round(samples[Math.round((place + 0.5) * length)]! / 16))).join("");
}

const joined = (...pieces: Uint8Array[]) => new Uint8Array(Buffer.concat(pieces));
const loaded = new Set<string>();
function carryOut(message: Record<string, any>, data: Uint8Array) {
  const { request, do: what, model, text, style, recordingText, sampleRate } = message;
  if (what === "cancel") return answer(message.cancels, { last: true });
  if (what === "load") {
    if (describedModel(model)?.needsGraphicsCard && existsSync(process.argv[2]!)) return answer(request, { error: `${describedModel(model)!.title} needs about 7.5 GB on the graphics card, and only 3.2 GB are free` });
    loaded.add(model);
  }
  if (what === "unload") loaded.delete(model);
  if (what === "hear") return answer(request, { text: hear(data, sampleRate), last: true });
  // Without noise is with every other sample gone, so that it is seen which one is used.
  if (what === "clean") return answer(request, { sampleRate: sampleRate / 2, last: true }, data.subarray(0, data.length / 2));
  // A file is the name of its format and the sample rate, and one that is read says its own text.
  if (what === "encode") return answer(request, { last: true }, joined(encoder.encode(`${message.format.toUpperCase()} ${sampleRate} `), data));
  if (what === "decode") {
    const [, said] = new TextDecoder().decode(data).split("a file that says: ");
    return answer(request, said === undefined ? { error: "Format not recognised" } : { sampleRate: rate, last: true }, said === undefined ? undefined : say(said));
  }
  if (what === "speak") {
    if (!loaded.has(model)) return answer(request, { error: "It is not loaded" });
    if (message.recording && !existsSync(message.recording)) return answer(request, { error: `There is no file ${message.recording}` });
    if (text === "fail") return answer(request, { error: "There is no room on the graphics card" });
    if (text === "crash") {
      console.error("Something is very wrong");
      process.exit(3);
    }
    const sound = say(`${style ? `(${style})` : ""}${recordingText ? `<${recordingText}>` : ""}${text}`);
    answer(request, { sampleRate: rate }, sound.subarray(0, sound.length / 2));
    if (text === "wait") return;
    answer(request, { sampleRate: rate }, sound.subarray(sound.length / 2));
  }
  answer(request, { last: true });
}

answer(0, { ready: true });
let left = Buffer.alloc(0);
for await (const piece of process.stdin as AsyncIterable<Buffer>) {
  left = Buffer.concat([left, piece]);
  while (true) {
    const end = left.indexOf(10);
    if (end < 0) break;
    const message = JSON.parse(left.subarray(0, end).toString());
    if (left.length < end + 1 + message.bytes) break;
    carryOut(message, new Uint8Array(left.subarray(end + 1, end + 1 + message.bytes)));
    left = left.subarray(end + 1 + message.bytes);
  }
}
