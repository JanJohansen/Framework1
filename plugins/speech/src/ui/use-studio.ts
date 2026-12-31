import { useF1 } from "@f1/sdk/vue";
import type { Manner, PreparedRecording, PreparedSound } from "../types/index.ts";
import type { RecordedSound } from "./sound-in.ts";
import { playStream, type Playing } from "./sound-out.ts";

/** In bytes. A long sound is sent in pieces, so that no message is too large. */
const pieceSize = 96_000;

/** Which recording is meant: one that is not saved yet, or that of a voice. */
export type RecordingSource = { readonly recording: string } | { readonly voice: string };

/** What the page asks the plugin server for, with sound in both directions. Call it in `setup`. What is played stops when the component is gone. */
export function useStudio() {
  const f1 = useF1();
  const ask = (what: string, given?: object) => f1.call(`speech/studio:calls.${what}`, given as Record<string, unknown>);

  async function send(recording: string, { data, sampleRate }: RecordedSound) {
    const stream = await f1.sendStream("speech/studio:inputs.recording", [{ audio: "pcm-s16", sampleRate, channels: 1, complete: true, recording }]);
    for (let place = 0; place < data.length; place += pieceSize) stream.send(data.subarray(place, place + pieceSize));
    stream.send(new Uint8Array(), { isEnd: true });
  }

  /** Gets a sound without playing it yet, so that it is there when the one before it has ended. It must be played or closed. */
  async function receive({ sound, sampleRate }: PreparedSound): Promise<{ play(): Playing; close(): void }> {
    const stream = await f1.receiveStream("speech/studio:outputs.sound", [{ audio: "pcm-s16", sampleRate, channels: 1, complete: true, sound }]);
    return { play: () => playStream(stream, sampleRate), close: () => stream.close() };
  }

  return {
    /** Gives a recording to the plugin server, which keeps it for a while. Returns its ID. */
    async addRecording(sound: RecordedSound): Promise<string> {
      const recording = (await ask("record")) as string;
      await send(recording, sound);
      return recording;
    },
    prepare: (recording: string, language: string) => ask("prepare", { recording, language }) as Promise<PreparedRecording>,
    /** Writes what is said. The sound is not kept. */
    async hear(sound: RecordedSound, language = "en"): Promise<string> {
      const recording = (await ask("listen")) as string;
      await send(recording, sound);
      return (await ask("hear", { recording, language })) as string;
    },
    soundOf: (source: RecordingSource, choice: { cleaned: boolean; normalized: boolean }) => ask("play", { ...source, ...choice }) as Promise<PreparedSound>,
    speak: (given: Manner & { text: string; recording?: string; recordingText?: string; cleaned?: boolean; normalized?: boolean }) => ask("speak", withoutEmpty(given)) as Promise<PreparedSound>,
    receive,
    play: async (sound: PreparedSound): Promise<Playing> => (await receive(sound)).play(),
    saveVoice: (given: { recording: string; name: string; text: string; language: string; usesCleaned: boolean; isNormalized: boolean }) => ask("saveVoice", given) as Promise<string>,
    makeSnippet: (given: Manner & { name: string; text: string }) => ask("makeSnippet", withoutEmpty(given)) as Promise<string>,
    makeSpeaker: (name: string) => ask("makeSpeaker", { name }) as Promise<string>,
    makeListener: (name: string) => ask("makeListener", { name }) as Promise<string>,
  };
}
export type Studio = ReturnType<typeof useStudio>;

/** What nobody has chosen is left out of a call. */
export const withoutEmpty = <Given extends object>(given: Given) => Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined && value !== "")) as Given;
export const problemOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
