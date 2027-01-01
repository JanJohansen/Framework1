import type { OutgoingStream } from "@f1/sdk";
import { spokenFormat, type UsedModel } from "../types/index.ts";
import type { ChoosingEngine } from "./choosing.ts";
import type { Utterance } from "./engine.ts";
import { messageOf } from "./models.ts";
import { createResampler, secondsOf } from "./sound.ts";

/** Lets sound go out no faster than it is heard. The tests have one of their own. */
export interface Clock {
  /** In milliseconds. */
  now(): number;
  wait(time: number): Promise<void>;
}
export const usualClock: Clock = { now: () => performance.now(), wait: (time) => new Promise((resolve) => setTimeout(resolve, time)) };

/** In milliseconds. How much of the sound is sent before it is to be heard, so that nothing is missing when the network is slow for a moment. */
const ahead = 500;

export interface SpeakingOptions {
  readonly engine: ChoosingEngine;
  readonly clock: Clock;
  speaking(isSpeaking: boolean): void;
  /** Which model says it, before the first sound. */
  used(model: UsedModel): void;
  /** Something has been said to its end. */
  finished(): void;
  /** What went wrong, or nothing when it works again. */
  problem(text: string | undefined): void;
}

/**
 * Says one thing after the other to everybody that receives the stream, as fast as it is heard. It is what a text to speech and a snippet are made of. Get one with
 * `createSpeaking`.
 */
export interface Speaking {
  say(utterance: Utterance): void;
  stop(): void;
  /** Somebody receives what is said from now on. */
  connect(stream: OutgoingStream): void;
}

export function createSpeaking({ engine, clock, speaking, used, finished, problem }: SpeakingOptions): Speaking {
  const streams = new Set<OutgoingStream>();
  let waiting: Utterance[] = [];
  let current: AbortController | undefined;

  function send(data: Uint8Array, isEnd = false) {
    for (const stream of streams) stream.send(data, { isEnd });
  }

  async function sayOne(utterance: Utterance, { signal }: AbortController) {
    if (streams.size === 0) throw new Error("Nobody receives the sound. Link it to something that plays it");
    let resample: ((piece: Uint8Array) => Uint8Array) | undefined;
    let startedAt: number | undefined;
    let sent = 0;
    for await (const { data, sampleRate } of engine.speak(utterance, signal, used)) {
      resample ??= createResampler(sampleRate, spokenFormat.sampleRate);
      const sound = { data: resample(data), sampleRate: spokenFormat.sampleRate };
      // In parts, since all of it can come at once, and must still be possible to stop.
      for (const part of partsOf(sound.data)) {
        startedAt ??= clock.now();
        const early = startedAt + sent - clock.now() - ahead;
        if (early > 0) await clock.wait(early);
        if (signal.aborted) return;
        send(part);
        sent += secondsOf({ data: part, sampleRate: spokenFormat.sampleRate }) * 1000;
      }
    }
    send(new Uint8Array(), true);
    const left = (startedAt ?? 0) + sent - clock.now();
    if (startedAt !== undefined && left > 0) await clock.wait(left);
    if (!signal.aborted) finished();
  }

  async function sayAll() {
    speaking(true);
    while (waiting.length > 0) {
      const control = new AbortController();
      current = control;
      try {
        await sayOne(waiting.shift()!, control);
        if (!control.signal.aborted) problem(undefined);
      } catch (error) {
        if (!control.signal.aborted) problem(messageOf(error));
      }
      // Whoever hears it must know that nothing more belongs to it.
      if (control.signal.aborted) send(new Uint8Array(), true);
    }
    current = undefined;
    speaking(false);
  }

  return {
    say(utterance) {
      waiting.push(utterance);
      if (!current) void sayAll();
    },
    stop() {
      waiting = [];
      current?.abort(new Error("It was stopped"));
    },
    connect(stream) {
      streams.add(stream);
      stream.onClosed(() => streams.delete(stream));
    },
  };
}

/** A tenth of a second each. */
function* partsOf(data: Uint8Array): Generator<Uint8Array> {
  const length = (spokenFormat.sampleRate / 10) * 2;
  for (let place = 0; place < data.length; place += length) yield data.subarray(place, place + length);
}
