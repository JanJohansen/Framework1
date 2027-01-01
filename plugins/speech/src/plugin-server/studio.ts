import { rm } from "node:fs/promises";
import { join } from "node:path";
import { F1Error, type Client, type IncomingStream, type OutgoingStream } from "@f1/sdk";
import { describedModel } from "../types/catalog.ts";
import { studio, type HeardText, type PreparedRecording, type PreparedSound, type UsedModel } from "../types/index.ts";
import type { ChoosingEngine } from "./choosing.ts";
import type { VoiceRecording } from "./engine.ts";
import { messageOf, type Models } from "./models.ts";
import type { Nodes } from "./nodes.ts";
import { recordingFile, writeRecordings } from "./recording-files.ts";
import { joined, normalized as normalizedSound, secondsOf, withOneChannel, type Sound } from "./sound.ts";
import type { Voices } from "./voices.ts";

/** In milliseconds. How long a recording that is not saved is kept, and a sound that nobody has begun to receive. */
const keptRecording = 3_600_000;
const keptSound = 60_000;
/** In bytes. */
const largestPart = 96_000;
/** In seconds. */
const longestRecording = 300;
const [shortestVoice, longestVoice] = [3, 30];

interface Recording {
  readonly folder: string;
  readonly arrived: PromiseWithResolvers<Sound>;
  isTaken: boolean;
  cleaned?: Sound;
}

export interface StudioOptions {
  readonly f1: Client;
  readonly folder: string;
  readonly engine: ChoosingEngine;
  readonly models: Models;
  readonly voices: Voices;
  readonly nodes: Nodes;
  /** Fails when this computer keeps no voices of its own. */
  requireOwnVoices(): void;
}

/**
 * Answers the page Speech, with the object `speech/studio`. A recording is first given an ID, then sent on a stream with the ID in its format, and is forgotten
 * after a while when no voice was made of it. What is to be heard goes the other way in the same manner.
 */
export async function startStudio({ f1, folder, engine, models, voices, nodes, requireOwnVoices }: StudioOptions): Promise<void> {
  const place = join(folder, "recordings");
  // What was not saved the last time.
  await rm(place, { recursive: true, force: true });
  const recordings = new Map<string, Recording>();
  const sounds = new Map<string, { pieces: AsyncIterable<Sound>; stop: () => void }>();

  function newRecording(): string {
    const id = crypto.randomUUID();
    const recording: Recording = { folder: join(place, id), arrived: Promise.withResolvers<Sound>(), isTaken: false };
    // Whoever waits for it is told, but perhaps nobody does.
    recording.arrived.promise.catch(() => {});
    recordings.set(id, recording);
    const timer = setTimeout(() => void forget(id), keptRecording);
    timer.unref();
    return id;
  }

  async function forget(id: string) {
    const recording = recordings.get(id);
    recordings.delete(id);
    recording?.arrived.reject(new F1Error("not-found", "The recording is not there any more"));
    if (recording) await rm(recording.folder, { recursive: true, force: true });
  }

  const requiredRecording = (id: string) => {
    const recording = recordings.get(id);
    if (!recording) throw new F1Error("not-found", "The recording is not there any more. Record it again");
    return recording;
  };

  function receive(stream: IncomingStream) {
    const { recording: id, sampleRate, channels = 1 } = stream.format as { recording?: string; sampleRate?: number; channels?: number };
    const recording = recordings.get(String(id));
    if (!recording || recording.isTaken || typeof sampleRate !== "number") throw new F1Error("not-allowed", "The recording must be asked for first");
    recording.isTaken = true;
    const pieces: Uint8Array[] = [];
    let seconds = 0;
    let isComplete = false;
    stream.onPiece(({ data, isEnd }) => {
      pieces.push(data);
      seconds += secondsOf({ data, sampleRate }) / channels;
      if (seconds > longestRecording) {
        recording.arrived.reject(new F1Error("invalid", `The recording is longer than ${longestRecording / 60} minutes`));
        stream.close();
      }
      if (!isEnd) return;
      isComplete = true;
      stream.close();
    });
    // Not before that, so that the next recording can be sent when this one has arrived.
    stream.onClosed(() => {
      if (isComplete) recording.arrived.resolve({ data: withOneChannel(joined(pieces), channels), sampleRate });
      else recording.arrived.reject(new F1Error("offline", "The recording did not arrive completely"));
    });
  }

  /** Makes a sound ready for the one who asked for it. It is made when somebody waits for it, and its sample rate is known from the first piece. */
  async function offer(made: AsyncIterable<Sound>, control = new AbortController()): Promise<PreparedSound> {
    const pieces = made[Symbol.asyncIterator]();
    const first = await pieces.next();
    if (first.done) throw new F1Error("failed", "The model returned no audio");
    const id = crypto.randomUUID();
    async function* all() {
      yield first.value as Sound;
      while (true) {
        const next = await pieces.next();
        if (next.done) return;
        yield next.value;
      }
    }
    const stop = () => {
      control.abort(new Error("Nothing receives the audio"));
      void pieces.return?.();
    };
    sounds.set(id, { pieces: all(), stop });
    const timer = setTimeout(() => sounds.delete(id) && stop(), keptSound);
    timer.unref();
    return { sound: id, sampleRate: first.value.sampleRate };
  }

  function sendSound(stream: OutgoingStream) {
    const id = String(stream.format.sound);
    const sound = sounds.get(id);
    if (!sound) throw new F1Error("not-found", "There is no such sound");
    sounds.delete(id);
    let isWanted = true;
    stream.onClosed(() => {
      if (isWanted) sound.stop();
      isWanted = false;
    });
    void (async () => {
      try {
        for await (const { data } of sound.pieces) {
          // In parts, since all of a long sound can come at once, and is then too large for one message.
          for (let part = 0; part < data.length && isWanted; part += largestPart) stream.send(data.subarray(part, part + largestPart));
        }
        stream.send(new Uint8Array(), { isEnd: true });
      } catch (error) {
        if (isWanted) console.error(error);
      }
      isWanted = false;
      stream.close();
    })();
  }

  async function* only(sound: Sound) {
    yield sound;
  }

  async function prepare(id: string, model: string, language?: string): Promise<PreparedRecording> {
    const recording = requiredRecording(id);
    const original = await recording.arrived.promise;
    const problems: string[] = [];
    const seconds = secondsOf(original);
    if (seconds < shortestVoice || seconds > longestVoice) problems.push(`The recording is ${Math.round(seconds)} seconds long. A voice needs from ${shortestVoice} to ${longestVoice} seconds`);
    try {
      recording.cleaned = await models.clean(original);
    } catch (error) {
      problems.push(`The noise is not removed. ${messageOf(error)}`);
    }
    await writeRecordings(recording.folder, original, recording.cleaned);
    // From the original, since a word can be changed when the noise is removed.
    const { text, ...used } = await engine.hear(model, original, language).catch((error: unknown): HeardText => {
      problems.push(`Write the text yourself. ${messageOf(error)}`);
      return { text: "", model };
    });
    if (used.fallbackReason !== undefined) problems.push(`The text is written by ${describedModel(used.model)?.title}. ${used.fallbackReason}`);
    return { text, seconds, isCleaned: recording.cleaned !== undefined, problems };
  }

  f1.announce("studio", {
    type: [studio],
    name: "Studio for speech",
    onStreamInput: { recording: receive },
    onStreamOutput: { sound: sendSound },
    onCall: {
      record() {
        requireOwnVoices();
        return newRecording();
      },
      listen: () => newRecording(),
      async prepare({ recording, language, model = engine.usualModel("hear", language) }) {
        return prepare(recording, model, language);
      },
      async hear({ recording, language, model = engine.usualModel("hear", language) }) {
        const sound = await requiredRecording(recording).arrived.promise;
        await forget(recording);
        return engine.hear(model, sound, language);
      },
      async play({ recording, voice, cleaned, normalized = false }) {
        if (voice !== undefined) return offer(only(await voices.soundOf(voice, { cleaned, normalized })));
        const { arrived, cleaned: withoutNoise } = requiredRecording(recording ?? "");
        const sound = cleaned && withoutNoise ? withoutNoise : await arrived.promise;
        return offer(only(normalized ? normalizedSound(sound) : sound));
      },
      async speak({ recording: id, recordingText = "", cleaned = false, normalized = false, ...utterance }) {
        let given: VoiceRecording | undefined;
        if (id !== undefined) {
          const recording = requiredRecording(id);
          given = { recording: recordingFile(recording.folder, { cleaned: cleaned && recording.cleaned !== undefined, normalized }), recordingText };
        }
        const control = new AbortController();
        let used: UsedModel | undefined;
        const prepared = await offer(engine.speak(utterance, control.signal, (now) => (used = now), given), control);
        return { ...prepared, ...used };
      },
      async saveVoice({ recording: id, isNormalized = false, ...facts }) {
        const recording = requiredRecording(id);
        const original = await recording.arrived.promise;
        const seconds = secondsOf(original);
        if (seconds < shortestVoice || seconds > longestVoice) throw new F1Error("invalid", `A voice needs a recording of ${shortestVoice} to ${longestVoice} seconds, and this one is ${Math.round(seconds)}`);
        const voice = await voices.add({ ...facts, isNormalized }, original, recording.cleaned);
        await forget(id);
        return voice;
      },
      makeSnippet: (given) => nodes.makeSnippet(given),
      makeTextToSpeech: ({ name }) => nodes.makeTextToSpeech(name),
      makeSpeechToText: ({ name }) => nodes.makeSpeechToText(name),
    },
  });
}
