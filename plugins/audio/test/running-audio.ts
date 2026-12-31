import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client, IncomingStream, LiveObject, OutgoingStream } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startAudio, type AudioOptions } from "../src/plugin-server/audio.ts";
import type { Decoder } from "../src/plugin-server/decoder.ts";
import { audioBrowser, managerId } from "../src/types/index.ts";
import { priorities, type Priority } from "../sdk/src/mixer.ts";

/** Waits for something that no answer tells about. The time limit of the test ends it if it never happens. */
export async function until(condition: () => unknown): Promise<void> {
  while (!(await condition())) await Bun.sleep(1);
}

/** The plugin in F1. Get it from `startTestAudio`. */
export interface RunningAudio {
  readonly hub: TestHub;
  /** An administrator. */
  readonly administrator: Client;
  /** Where the files of the plugin are. */
  readonly folder: string;
  /** Runs each time that the clock is asked to wait, with how much time has passed. The clock never waits, and goes on by itself. A test about long audio waits in it until that much has arrived, since F1 leaves out pieces for a receiver that is too slow. */
  whileWaiting: (time: number) => unknown;
  /** `whileAway` runs when the plugin has stopped. */
  restart(whileAway?: () => unknown): Promise<void>;
  object(id: string): Promise<LiveObject>;
  value(id: string, output: string): Promise<unknown>;
  untilIs(id: string, output: string, wanted: unknown): Promise<void>;
  make(call: string, given: Record<string, unknown>): Promise<string>;
  stop(): Promise<void>;
}

export async function startTestAudio(options: Partial<Omit<AudioOptions, "f1" | "folder">> = {}): Promise<RunningAudio> {
  const folder = await mkdtemp(join(tmpdir(), "f1-audio-"));
  const hub = await startTestHub({ file: join(folder, "saved.db"), plugins: ["audio"], pluginSecret: "made-up" });
  const administrator = await hub.connectAdministrator();
  let time = 0;
  const clock = {
    now: () => time,
    async wait(length: number) {
      time += length;
      await Bun.sleep(0);
      await running.whileWaiting(time);
    },
  };
  const decoder: Decoder = { isThere: () => false, decode: () => never() };
  async function start() {
    const f1 = await hub.connect("audio", { secret: "made-up" });
    return { f1, audio: await startAudio({ f1, folder: join(folder, "files"), decoder, clock, retryTimes: [1], ...options }) };
  }
  let started = await start();
  async function end() {
    started.audio.stop();
    started.f1.close();
  }
  const object = async (id: string) => (await administrator.get(id)) as LiveObject;
  const value = async (id: string, output: string) => (await object(id)).outputs[output]?.value;
  const running: RunningAudio = {
    whileWaiting: () => {},
    hub, administrator, folder: join(folder, "files"), object, value,
    async restart(whileAway) {
      await end();
      await whileAway?.();
      started = await start();
    },
    untilIs: (id, output, wanted) => until(async () => Bun.deepEquals(await value(id, output), wanted)),
    make: (call, given) => administrator.call(`${managerId}:calls.${call}`, given) as Promise<string>,
    async stop() {
      await end();
      await hub.stop();
      await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    },
  };
  return running;
}

const never = (): never => {
  throw new Error("The decoder is not to be used in this test");
};

/** A browser with audio that is made up. */
export interface MadeUpBrowser {
  readonly f1: Client;
  readonly id: string;
  /** What each input has got, as text, with a "|" at each end mark. */
  readonly heard: Record<Priority, string>;
  /** The formats of the streams that it has got. */
  readonly formats: object[];
  /** Whoever receives what is said to a router. */
  readonly routed: OutgoingStream[];
  /** Refuses streams with this text, for as long as there is one. */
  refusal?: string;
}

const bytesOf = (text: string) => new TextEncoder().encode(text);

/** `name` is that of the client. The browser is then called "Kitchen, sound" for `kitchen`. */
export async function connectBrowser(hub: TestHub, name: string): Promise<MadeUpBrowser> {
  const f1 = await hub.connect(name);
  const browser: MadeUpBrowser = { f1, id: `${name}/sound`, heard: { audio: "", announcement: "", alarm: "" }, formats: [], routed: [] };
  const listen = (priority: Priority) => (stream: IncomingStream) => {
    if (browser.refusal) throw new Error(browser.refusal);
    browser.formats.push(stream.format);
    stream.onPiece(({ data, isEnd }) => (browser.heard[priority] += new TextDecoder().decode(data) + (isEnd ? "|" : "")));
  };
  f1.announce("sound", {
    type: [audioBrowser],
    name: `${name[0]!.toUpperCase()}${name.slice(1)}, sound`,
    outputs: { isTalking: { value: false } },
    onStreamInput: Object.fromEntries(priorities.map((priority) => [priority, listen(priority)])),
    onStreamOutput: {
      _routedMicrophone(stream) {
        browser.routed.push(stream);
        stream.onClosed(() => void browser.routed.splice(browser.routed.indexOf(stream), 1));
      },
    },
  });
  await until(async () => (await f1.get(`${browser.id}:outputs.isTalking.value`).catch(() => undefined)) === false);
  return browser;
}

/** Sends texts as if they were audio, as a link does: the stream stays open. */
export async function openLink(client: Client, address: string, format = { audio: "pcm-s16", sampleRate: 48000, channels: 1 }) {
  const stream = await client.sendStream(address, [format]);
  return { play: (text: string, isEnd = false) => stream.send(bytesOf(text), { isEnd }), close: () => stream.close() };
}
