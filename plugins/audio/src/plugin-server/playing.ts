import type { OutgoingStream } from "@f1/sdk";
import { playedFormat } from "../types/index.ts";

/** Lets audio go out no faster than it is heard. The tests have one of their own. */
export interface Clock {
  /** In milliseconds. */
  now(): number;
  wait(time: number): Promise<void>;
}
export const usualClock: Clock = { now: () => performance.now(), wait: (time) => new Promise((resolve) => setTimeout(resolve, time)) };

/** Something that can be played, from its beginning each time. */
export interface PlayedSource {
  open(signal: AbortSignal): Promise<{
    readonly sound: AsyncIterable<Uint8Array> | Iterable<Uint8Array>;
    /** Whether it goes on until it is stopped, as a radio station does. When it ends anyway, it has been interrupted, and is opened again. */
    readonly isEndless: boolean;
  }>;
  /** Whether a failure can be over in a moment, as that of an address. It is then tried again. */
  readonly canComeBack: boolean;
}

/** In milliseconds. How much of the audio is sent before it is to be heard, so that nothing is missing when the network is slow for a moment. */
const ahead = 500;
/** In milliseconds. How long something that is played once waits when nobody receives it any longer, as when a link is opened again. */
const waitForReceiver = 5000;
/** How many files that cannot be played are passed over, one after the other. */
const mostFailures = 10;
/** In milliseconds. After so much audio, a station works, and the next interruption is a new one. */
const steadyAfter = 10_000;
const millisecondsOf = (bytes: number) => bytes / 2 / playedFormat.channels / (playedFormat.sampleRate / 1000);
const nobody = "Nobody receives the audio. Link it to something that plays it";

export interface PlayingOptions {
  readonly clock: Clock;
  /** In milliseconds. How long it waits before each new attempt after an interruption. The last one is used from then on. */
  readonly retryTimes: readonly number[];
  /** Whether it begins again when it has ended. It is asked each time. */
  isRepeated(): boolean;
  /** What goes on without a pause when a file has ended, or when it cannot be played. Nothing when that was all. */
  following?(): Promise<PlayedSource | undefined>;
  /** Whether it waits for somebody who receives it, and does not fail. That is so for what is repeated, and for what somebody has on for a long time. */
  canWait?(): boolean;
  playing(isPlaying: boolean): void;
  /** Whether it has been started, and begins when somebody receives it. */
  waiting?(isWaiting: boolean): void;
  /** It has been played to its end. */
  finished(): void;
  /** Nothing is on any more, whatever the reason is. */
  ended?(): void;
  /** What is wrong, or nothing when it works again. */
  problem(text: string | undefined): void;
}

/** Plays one source at a time to everybody that receives the stream, as fast as it is heard. A player is made of it. Get one with `createPlaying`. */
export interface Playing {
  /** Whether something has been started that has not ended, also while it waits for somebody who receives it. */
  readonly isOn: boolean;
  /** Replaces what is played. */
  play(source: PlayedSource): void;
  stop(): void;
  /** Somebody receives what is played from now on. */
  connect(stream: OutgoingStream): void;
}

export function createPlaying({ clock, retryTimes, isRepeated, following = async () => undefined, canWait = isRepeated, playing, waiting = () => {}, finished, ended = () => {}, problem }: PlayingOptions): Playing {
  const streams = new Set<OutgoingStream>();
  let someone = Promise.withResolvers<void>();
  let control: AbortController | undefined;
  /** Whether something has been sent since the last end mark. */
  let isOpen = false;

  function send(data: Uint8Array) {
    if (!isOpen) playing(true);
    isOpen = true;
    for (const stream of streams) stream.send(data);
  }
  /** Whoever hears it must know that nothing more belongs to it. */
  function mark() {
    if (!isOpen) return;
    isOpen = false;
    for (const stream of streams) stream.send(new Uint8Array(), { isEnd: true });
    playing(false);
  }

  async function run(first: PlayedSource, { signal }: AbortController) {
    const stopped = new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
    /** When what is sent now is to be heard. */
    let heardAt = clock.now();
    let attempts = 0;
    let failures = 0;
    let source = first;

    /** Finished when somebody receives it. Fails when there is nobody and it is to be played once. */
    async function receiver(waits: boolean) {
      if (streams.size > 0) return;
      mark();
      if (waits) waiting(true);
      problem(waits ? undefined : nobody);
      await Promise.race([someone.promise, stopped, ...(waits ? [] : [clock.wait(waitForReceiver)])]);
      if (signal.aborted) return;
      if (streams.size === 0) throw new Error(nobody);
      waiting(false);
      problem(undefined);
    }

    /** Plays it from its beginning. Returns whether it was interrupted. */
    async function playOnce(): Promise<boolean> {
      const { sound, isEndless } = await source.open(signal);
      let length = 0;
      for await (const data of inParts(sound)) {
        if (signal.aborted) return false;
        if (streams.size === 0) {
          // What a station sends meanwhile is not to be heard later, so it is opened again.
          if (isEndless) return true;
          await receiver(canWait());
        }
        // After a pause, it goes on from now, and does not hurry to catch up.
        heardAt = Math.max(heardAt, clock.now());
        const early = heardAt - clock.now() - ahead;
        if (early > 0) await clock.wait(early);
        if (signal.aborted) return false;
        if (length === 0) problem(undefined);
        send(data);
        const milliseconds = millisecondsOf(data.length);
        heardAt += milliseconds;
        length += milliseconds;
        if (length >= steadyAfter) attempts = 0;
      }
      if (length === 0 && !signal.aborted) throw new Error("There is no audio in it");
      return isEndless;
    }

    if (streams.size === 0 && !source.canComeBack && !canWait()) throw new Error(nobody);
    while (!signal.aborted) {
      // Nothing is decoded while nobody receives it.
      await receiver(true);
      if (signal.aborted) return;
      try {
        const isInterrupted = await playOnce();
        if (signal.aborted) return;
        if (!isInterrupted) {
          failures = 0;
          const next = await following();
          if (signal.aborted) return;
          if (next) {
            source = next;
            continue;
          }
          if (isRepeated()) continue;
          break;
        }
        mark();
        if (streams.size === 0) continue;
        problem("The station was interrupted, and is tried again");
      } catch (error) {
        if (signal.aborted) return;
        if (!source.canComeBack && streams.size > 0 && ++failures < mostFailures) {
          const next = await following();
          if (signal.aborted) return;
          if (next) {
            source = next;
            continue;
          }
        }
        mark();
        if (!source.canComeBack || streams.size === 0) throw error;
        problem(`${error instanceof Error ? error.message : String(error)}. It is tried again`);
      }
      await Promise.race([clock.wait(retryTimes[Math.min(attempts++, retryTimes.length - 1)]!), stopped]);
    }
    if (signal.aborted) return;
    mark();
    const left = heardAt - clock.now();
    if (left > 0) await Promise.race([clock.wait(left), stopped]);
    if (!signal.aborted) finished();
  }

  /** What is played next follows at once, so nothing has ended yet. */
  function interrupt() {
    control?.abort(new Error("It was stopped"));
    control = undefined;
    mark();
    waiting(false);
  }

  return {
    get isOn() {
      return control !== undefined;
    },
    play(source) {
      interrupt();
      const mine = (control = new AbortController());
      problem(undefined);
      run(source, mine)
        .catch((error: unknown) => {
          if (mine.signal.aborted) return;
          mark();
          problem(error instanceof Error ? error.message : String(error));
        })
        .finally(() => {
          if (control === mine) {
            control = undefined;
            ended();
          }
          // Ends a decoder that is still there.
          mine.abort();
        });
    },
    stop() {
      interrupt();
      ended();
      problem(undefined);
    },
    connect(stream) {
      streams.add(stream);
      someone.resolve();
      stream.onClosed(() => {
        streams.delete(stream);
        if (streams.size === 0) someone = Promise.withResolvers<void>();
      });
    },
  };
}

/** A tenth of a second each, so that it can be stopped soon. A decoder divides its pieces anywhere, also in the middle of a sample. */
async function* inParts(sound: AsyncIterable<Uint8Array> | Iterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  const frame = playedFormat.channels * 2;
  const most = (playedFormat.sampleRate / 10) * frame;
  let left: Uint8Array = new Uint8Array();
  for await (const piece of sound) {
    const all = left.length === 0 ? piece : Buffer.concat([left, piece]);
    const whole = all.length - (all.length % frame);
    for (let place = 0; place < whole; place += most) yield all.subarray(place, Math.min(place + most, whole));
    left = all.slice(whole);
  }
}
