import { timingSafeEqual } from "node:crypto";
import { catalog } from "../types/catalog.ts";
import type { RealModelState } from "../types/index.ts";
import type { Engine } from "./engine.ts";
import { messageOf, type Models } from "./models.ts";
import { answerAsOpenAi, errorResponse, voiceName } from "./openai-interface.ts";
import { headerLength, joined, readWav, writeWav, type Sound } from "./sound.ts";
import type { SharedVoice, Voices } from "./voices.ts";

/** What the computer with the models tells the others: the models that can be used there, and its voices. */
interface SharedState {
  /** Goes up each time something has changed. */
  readonly version: number;
  /** Is another one each time that the program has started, since `version` begins anew. */
  readonly run: string;
  readonly models: readonly string[];
  /** The state of each of them. An F1 from before 2027-01-01 does not send it. */
  readonly states?: Readonly<Record<string, RealModelState>>;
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

/**
 * Lets other computers and programs that have the key use the models and the voices of this one, on a port of its own. Returns what ends it. Speaking and hearing are
 * asked for through the interface of OpenAI. What that does not have, and only another F1 asks for, is `/state`, `/recording` and `/load`.
 */
export function shareSpeech({ port, key, models, voices }: ShareOptions): { port: number; change(): void; stop(): Promise<void> } {
  const run = crypto.randomUUID();
  let version = 1;
  let questions: (() => void)[] = [];
  function change() {
    version++;
    for (const answer of questions.splice(0)) answer();
  }
  function state(): SharedState {
    const usable = catalog.filter(({ id }) => models.canUse(id)).map(({ id }) => id);
    return { version, run, models: usable, states: Object.fromEntries(usable.map((id) => [id, models.stateOf(id)])), voices: voices.shared() };
  }
  const digest = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest();
  // Also as it is, for other programs, which do not know how F1 writes it.
  const expected = [written(key), `Bearer ${key}`].map(digest);
  const isAllowed = (request: Request) => {
    const given = digest(request.headers.get("authorization") ?? "");
    return expected.some((each) => timingSafeEqual(given, each));
  };

  async function answer(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname.startsWith("/v1/")) return answerAsOpenAi(request, { models, voices });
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
    if (pathname === "/load" && request.method === "POST") {
      await models.load(searchParams.get("model") ?? "");
      return new Response();
    }
    return new Response("Not found", { status: 404 });
  }

  const server = Bun.serve({
    port,
    hostname: "0.0.0.0",
    idleTimeout: 0,
    maxRequestBodySize: mostBytes,
    async fetch(request) {
      if (!isAllowed(request)) return errorResponse(401, "The key is wrong");
      try {
        return await answer(request);
      } catch (error) {
        return errorResponse(500, messageOf(error));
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
  /** Called when the models that can be used there, or their states, have changed. There are none while it cannot be reached. */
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
  let states: SharedState["states"];

  async function ask(path: string, options: { method?: string; body?: string | FormData; signal?: AbortSignal } = {}): Promise<Response> {
    const response = await fetch(`http://${address}${path}`, { ...options, signal: AbortSignal.any([control.signal, ...(options.signal ? [options.signal] : [])]), headers: { authorization: written(key) } });
    if (response.status === 401) throw new WrongKey("The other computer says that the key is wrong. Set the same key on both");
    if (!response.ok) throw new Error(await errorIn(response));
    return response;
  }
  const readRecording = async (voice: string) => readWav(await (await ask(`/recording?voice=${encodeURIComponent(voice)}`)).bytes());

  function setModels(ids: readonly string[], given?: SharedState["states"]) {
    models = new Set(ids);
    states = given;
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
        setModels(state.models, state.states);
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
    stateOf: (model) => states?.[model],
    async load(model) {
      await ask(`/load?model=${encodeURIComponent(model)}`, { method: "POST" });
    },
    async *speak({ text, model, voice, style, language }, signal) {
      const body = { model, input: text, voice: voice ? voiceName(voice) : "default", response_format: "wav", ...(style && { instructions: style }), ...(language && { language }) };
      const response = await ask("/v1/audio/speech", { method: "POST", body: JSON.stringify(body), signal });
      let sampleRate: number | undefined;
      let left: Uint8Array = new Uint8Array();
      for await (const piece of response.body!) {
        // The network divides it where it likes, also in the middle of the header or of a sample.
        left = joined([left, piece]);
        if (sampleRate === undefined) {
          if (left.length < headerLength) continue;
          ({ sampleRate, data: left } = readWav(left));
        }
        const whole = left.length - (left.length % 2);
        if (whole > 0) yield { data: left.subarray(0, whole), sampleRate };
        left = left.subarray(whole);
      }
    },
    async hear(model, sound) {
      const body = new FormData();
      body.set("model", model);
      body.set("file", new Blob([writeWav(sound)], { type: "audio/wav" }), "sound.wav");
      return ((await (await ask("/v1/audio/transcriptions", { method: "POST", body })).json()) as { text: string }).text;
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

/** Why the other computer refused something. */
async function errorIn(response: Response): Promise<string> {
  const text = await response.text();
  try {
    return (JSON.parse(text) as { error: { message: string } }).error.message;
  } catch {
    // Only an F1 from before it had the interface of OpenAI answers so.
    return response.status === 404 ? "The computer with the models has an older version of F1. Update it" : text;
  }
}

class WrongKey extends Error {}
