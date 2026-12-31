import { timingSafeEqual } from "node:crypto";
import { catalog } from "../types/catalog.ts";
import type { Engine, Utterance } from "./engine.ts";
import { messageOf, type Models } from "./models.ts";
import { readWav, writeWav, type Sound } from "./sound.ts";
import type { SharedVoice, Voices } from "./voices.ts";

/** What the computer with the models tells the others: the models that can be used there, and its voices. */
interface SharedState {
  /** Goes up each time something has changed. */
  readonly version: number;
  /** Is another one each time that the program has started, since `version` begins anew. */
  readonly run: string;
  readonly models: readonly string[];
  readonly voices: readonly SharedVoice[];
}

/** In milliseconds. How long a question about what has changed is held back when nothing has. */
const holdQuestion = 25_000;
/** In bytes. More than the longest sound that is heard in one piece, at 48 kHz. */
const mostBytes = 64 * 1024 * 1024;

export interface ShareOptions {
  readonly port: number;
  readonly key: string;
  readonly models: Models;
  readonly voices: Voices;
}

/** The port that is used when an address does not say another. It is the usual value of the setting too. */
export const usualPort = 4310;

/** The address with its port, from what somebody writes, which can also be a link. */
export function serverAddress(given: string): string {
  const address = given.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return /:\d+$/.test(address) ? address : `${address}:${usualPort}`;
}

/** A key can be any text, and a header of HTTP cannot, so it is written as in a link. */
const written = (key: string) => `Bearer ${encodeURIComponent(key)}`;

/** Lets other computers that have the key use the models and the voices of this one, on a port of its own. Returns what ends it. */
export function shareSpeech({ port, key, models, voices }: ShareOptions): { port: number; change(): void; stop(): Promise<void> } {
  const run = crypto.randomUUID();
  let version = 1;
  let questions: (() => void)[] = [];
  function change() {
    version++;
    for (const answer of questions.splice(0)) answer();
  }
  const state = (): SharedState => ({ version, run, models: catalog.filter(({ id }) => models.canUse(id)).map(({ id }) => id), voices: voices.shared() });
  const digest = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest();
  // Also as it is, for other programs, which do not know how F1 writes it.
  const expected = [written(key), `Bearer ${key}`].map(digest);
  const isAllowed = (request: Request) => {
    const given = digest(request.headers.get("authorization") ?? "");
    return expected.some((each) => timingSafeEqual(given, each));
  };

  async function answer(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname === "/state") {
      if (searchParams.get("run") === run && searchParams.get("since") === String(version)) {
        const { promise, resolve } = Promise.withResolvers<void>();
        const timer = setTimeout(resolve, holdQuestion);
        questions.push(resolve);
        await promise;
        clearTimeout(timer);
        questions = questions.filter((each) => each !== resolve);
      }
      return Response.json(state());
    }
    if (pathname === "/recording") return new Response(await Bun.file(voices.recordingOf(searchParams.get("voice") ?? "").recording).bytes());
    if (request.method !== "POST") return new Response("Not found", { status: 404 });
    if (pathname === "/hear") return Response.json({ text: await models.hear(searchParams.get("model") ?? "", readWav(await request.bytes())) });
    if (pathname === "/speak") return speak((await request.json()) as Utterance, request.signal);
    return new Response("Not found", { status: 404 });
  }

  /** The sample rate is in the header, so the answer begins with the first sound. */
  async function speak({ text, model, voice, style, language }: Utterance, signal: AbortSignal): Promise<Response> {
    const control = new AbortController();
    signal.addEventListener("abort", () => control.abort(new Error("Nobody listens")), { once: true });
    const pieces = models.speak({ text, model, ...(style && { style }), ...(language && { language }) }, control.signal, voice ? voices.recordingOf(voice) : undefined);
    const first = await pieces.next();
    if (first.done) throw new Error("The model made no sound");
    const body = new ReadableStream<Uint8Array>({
      start: (out) => out.enqueue(first.value.data),
      async pull(out) {
        const next = await pieces.next().catch((error: unknown) => void out.error(error));
        if (next?.done) out.close();
        else if (next) out.enqueue(next.value.data);
      },
      cancel: () => control.abort(new Error("Nobody listens")),
    });
    return new Response(body, { headers: { "x-sample-rate": String(first.value.sampleRate) } });
  }

  const server = Bun.serve({
    port,
    hostname: "0.0.0.0",
    idleTimeout: 0,
    maxRequestBodySize: mostBytes,
    async fetch(request) {
      if (!isAllowed(request)) return new Response("The key is wrong", { status: 401 });
      try {
        return await answer(request);
      } catch (error) {
        return new Response(messageOf(error), { status: 500 });
      }
    },
  });
  return {
    port: server.port!,
    change,
    async stop() {
      for (const answerNow of questions.splice(0)) answerNow();
      await server.stop(true);
    },
  };
}

export interface OtherComputerOptions {
  /** Such as `192.168.1.20:4310`. */
  readonly address: string;
  readonly key: string;
  /** In milliseconds. How long it waits before it tries again, longer each time. */
  readonly retryTimes: readonly number[];
  /** Called when the models that can be used there have changed. There are none while it cannot be reached. */
  onModels(models: ReadonlySet<string>): void;
  /** The voices, with what reads a recording. */
  onVoices(voices: readonly SharedVoice[], read: (voice: string) => Promise<Sound>): Promise<void>;
  /** Why it cannot be used, or nothing when it can. */
  onProblem(text: string | undefined): void;
}

/** A computer with the models, that this one uses. It is asked again and again until `stop`. */
export interface OtherComputer extends Engine {
  canUse(model: string): boolean;
  stop(): void;
}

/** In milliseconds. How long an answer may take that is not held back on purpose. */
const answerWithin = 10_000;

export function useOtherComputer({ address, key, retryTimes, onModels, onVoices, onProblem }: OtherComputerOptions): OtherComputer {
  const control = new AbortController();
  let models: ReadonlySet<string> = new Set();

  async function ask(path: string, options: { method?: string; body?: string | Uint8Array<ArrayBuffer>; signal?: AbortSignal } = {}): Promise<Response> {
    const response = await fetch(`http://${address}${path}`, { ...options, signal: AbortSignal.any([control.signal, ...(options.signal ? [options.signal] : [])]), headers: { authorization: written(key) } });
    if (response.status === 401) throw new WrongKey("The other computer says that the key is wrong. Set the same key on both");
    if (!response.ok) throw new Error(await response.text());
    return response;
  }
  const readRecording = async (voice: string) => readWav(await (await ask(`/recording?voice=${encodeURIComponent(voice)}`)).bytes());

  function setModels(ids: readonly string[]) {
    models = new Set(ids);
    onModels(models);
  }

  async function follow() {
    let attempts = 0;
    let known: SharedState | undefined;
    while (!control.signal.aborted) {
      try {
        const limit = AbortSignal.timeout(known ? holdQuestion + answerWithin : answerWithin);
        const state = (await (await ask(`/state${known ? `?run=${known.run}&since=${known.version}` : ""}`, { signal: limit })).json()) as SharedState;
        attempts = 0;
        if (known?.run === state.run && known.version === state.version) continue;
        setModels(state.models);
        await onVoices(state.voices, readRecording);
        known = state;
        onProblem(undefined);
      } catch (error) {
        if (control.signal.aborted) return;
        known = undefined;
        setModels([]);
        onProblem(error instanceof WrongKey ? error.message : `The computer with the models at ${address} cannot be reached. ${whyNot(error)}. What is installed here is used until then`);
        const { promise, resolve } = Promise.withResolvers<void>();
        const timer = setTimeout(resolve, retryTimes[Math.min(attempts++, retryTimes.length - 1)]);
        control.signal.addEventListener("abort", () => resolve(), { once: true });
        await promise;
        clearTimeout(timer);
      }
    }
  }
  void follow();

  return {
    canUse: (model) => models.has(model),
    async *speak(utterance, signal) {
      const response = await ask("/speak", { method: "POST", body: JSON.stringify(utterance), signal });
      const sampleRate = Number(response.headers.get("x-sample-rate"));
      let odd: Uint8Array = new Uint8Array();
      for await (const piece of response.body!) {
        // The network divides it where it likes, also in the middle of a sample.
        const all = new Uint8Array(odd.length + piece.length);
        all.set(odd);
        all.set(piece, odd.length);
        const whole = all.length - (all.length % 2);
        odd = all.subarray(whole);
        if (whole > 0) yield { data: all.subarray(0, whole), sampleRate };
      }
    },
    async hear(model, sound) {
      const response = await ask(`/hear?model=${encodeURIComponent(model)}`, { method: "POST", body: writeWav(sound) });
      return ((await response.json()) as { text: string }).text;
    },
    stop() {
      control.abort();
      if (models.size > 0) setModels([]);
    },
  };
}

/** What an administrator can look at, since "cannot be reached" has several causes. */
function whyNot(error: unknown): string {
  const { name, code, message } = error as { name?: string; code?: string; message?: string };
  if (name === "TimeoutError") return "It does not answer at all. A firewall on that computer can be the cause, or the network of the container when F1 runs in Docker";
  if (code === "ConnectionRefused" || code === "ECONNREFUSED") return "Nothing answers on that port. F1 must run there with a key set, and with this port under Port for others";
  return `It says: ${message ?? String(error)}`;
}

class WrongKey extends Error {}
