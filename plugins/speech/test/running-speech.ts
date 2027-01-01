import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client, IncomingStream, LiveObject } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startSpeech } from "../src/plugin-server/speech.ts";
import type { ModelId } from "../src/types/catalog.ts";
import type { PreparedSound } from "../src/types/index.ts";
import { createMadeUpRuntime, type MadeUpRuntime } from "./made-up-runtime.ts";

/** Waits for something that no answer tells about. The time limit of the test ends it if it never happens. */
export async function until(condition: () => unknown): Promise<void> {
  while (!(await condition())) await Bun.sleep(1);
}

/** The plugin with made-up models, in F1. */
export interface RunningSpeech {
  readonly hub: TestHub;
  /** An administrator. */
  readonly browser: Client;
  readonly runtime: MadeUpRuntime;
  /** What the clock has been asked to wait for, in milliseconds. It never waits, and goes on by itself. */
  readonly waits: number[];
  /** Runs each time that the clock is asked to wait, with how much time has passed. A test about a long sound waits in it until that much has arrived, since F1 leaves out pieces for a receiver that is too slow. */
  whileWaiting: (time: number) => unknown;
  readonly folder: string;
  sharedPort(): number | undefined;
  /** `whileAway` runs when the plugin has stopped. */
  restart(whileAway?: () => unknown): Promise<void>;
  object(id: string): Promise<LiveObject>;
  value(id: string, output: string): Promise<unknown>;
  untilIs(id: string, output: string, wanted: unknown): Promise<void>;
  call(address: string, given?: Record<string, unknown>): Promise<any>;
  /** Sends a sound as the page does, to an ID from `record` or `listen`. */
  send(recording: string, sound: Uint8Array, sampleRate?: number): Promise<void>;
  /** All of a sound that `speak` or `play` has prepared. */
  receive(sound: PreparedSound): Promise<Uint8Array>;
  stop(): Promise<void>;
}

/** Everything of a stream until its end mark, without waiting for the stream to close. */
export async function untilEnd(stream: IncomingStream): Promise<Uint8Array> {
  const pieces: Uint8Array[] = [];
  const { promise, resolve } = Promise.withResolvers<void>();
  stream.onPiece(({ data, isEnd }) => {
    pieces.push(data);
    if (isEnd) resolve();
  });
  stream.onClosed(resolve);
  await promise;
  return Buffer.concat(pieces);
}

export async function startTestSpeech({ installed = ["parakeet-v3", "voxcpm", "dpdfnet"] as ModelId[], name = "speech" } = {}): Promise<RunningSpeech> {
  const folder = await mkdtemp(join(tmpdir(), "f1-speech-"));
  const hub = await startTestHub({ file: join(folder, "saved.db"), plugins: [name], pluginSecret: "made-up" });
  const browser = await hub.connectAdministrator();
  const waits: number[] = [];
  let time = 0;
  const clock = {
    now: () => time,
    async wait(length: number) {
      waits.push(length);
      time += length;
      await running.whileWaiting(time);
    },
  };
  const runtime = createMadeUpRuntime(installed, folder);

  async function start() {
    const f1 = await hub.connect(name, { secret: "made-up" });
    const speech = await startSpeech({ f1, folder, runtime, clock, retryTimes: [1] });
    return { f1, speech };
  }
  let started = await start();
  async function end() {
    await started.speech.stop();
    started.f1.close();
  }
  const object = async (id: string) => (await browser.get(id)) as LiveObject;
  const value = async (id: string, output: string) => (await object(id)).outputs[output]?.value;

  const running: RunningSpeech = {
    hub, browser, runtime, waits, folder, object, value,
    whileWaiting: () => {},
    sharedPort: () => started.speech.sharedPort(),
    async restart(whileAway) {
      await end();
      await whileAway?.();
      started = await start();
    },
    untilIs: (id, output, wanted) => until(async () => Bun.deepEquals(await value(id, output), wanted)),
    call: (address, given) => browser.call(address, given),
    async send(recording, sound, sampleRate = 24000) {
      const stream = await browser.sendStream(`${name}/studio:inputs.recording`, [{ audio: "pcm-s16", sampleRate, channels: 1, complete: true, recording }]);
      stream.send(sound, { isEnd: true });
    },
    receive: async ({ sound, sampleRate }) => untilEnd(await browser.receiveStream(`${name}/studio:outputs.sound`, [{ audio: "pcm-s16", sampleRate, channels: 1, complete: true, sound }])),
    async stop() {
      await end();
      await hub.stop();
      await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    },
  };
  return running;
}

const samplesPerLetter = 24;
/** A sound that the made-up models hear as this text, repeated until it is at least so many seconds long. */
export function soundOf(text: string, seconds = 0): Uint8Array {
  const letters = [...text.repeat(Math.max(1, Math.ceil((seconds * 24000) / (text.length * samplesPerLetter))))];
  const samples = new Int16Array(letters.length * samplesPerLetter);
  letters.forEach((letter, place) => samples.fill(letter.charCodeAt(0) * 16, place * samplesPerLetter, (place + 1) * samplesPerLetter));
  return new Uint8Array(samples.buffer);
}
/** What the made-up models say in it. */
export function textIn(sound: Uint8Array, sampleRate = 24000): string {
  const samples = new Int16Array(sound.slice().buffer);
  const length = (samplesPerLetter * sampleRate) / 24000;
  return Array.from({ length: Math.round(samples.length / length) }, (_, place) => String.fromCharCode(Math.round(samples[Math.round((place + 0.5) * length)]! / 16))).join("");
}
