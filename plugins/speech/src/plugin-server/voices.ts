import { rm } from "node:fs/promises";
import { join } from "node:path";
import { F1Error, nameFrom, type Client, type OwnedObject } from "@f1/sdk";
import { speechVoice } from "../types/index.ts";
import type { VoiceRecording } from "./engine.ts";
import { idFrom, savedObjects } from "./ids.ts";
import { recordingFile, writeNormalized, writeRecordings, type RecordingChoice } from "./recording-files.ts";
import { normalized as normalizedSound, readWav, secondsOf, type Sound } from "./sound.ts";

type Language = "en" | "da" | "de" | "es" | "fr" | "it" | "nl" | "no" | "pl" | "pt" | "sv";

/** What is known of a voice, besides its recordings. */
export interface VoiceFacts {
  readonly name: string;
  readonly text: string;
  readonly language: string;
  readonly usesCleaned: boolean;
  readonly isNormalized: boolean;
}

/** A voice as another computer gets it, with a mark that changes when it has to be read again. */
export interface SharedVoice extends Omit<VoiceFacts, "usesCleaned" | "isNormalized"> {
  readonly id: string;
  readonly mark: string;
}

interface Voice {
  facts: VoiceFacts;
  /** Where its recordings are. */
  readonly folder: string;
  readonly hasCleaned: boolean;
  readonly seconds: number;
  /** For one that belongs to another computer, as that one gave it. */
  readonly mark?: string;
  object: OwnedObject<readonly [typeof speechVoice]>;
}

/**
 * The voices, each an object that is saved, with its recordings in files. Those of another computer are copied here, so that they can be used when that one is
 * off. Get them from `startVoices`.
 */
export interface Voices {
  /** Returns the ID of the new voice. */
  add(facts: VoiceFacts, original: Sound, cleaned: Sound | undefined): Promise<string>;
  /** What the models need of it. Fails when there is no such voice. */
  recordingOf(id: string): VoiceRecording;
  /** One of its recordings. */
  soundOf(id: string, choice: RecordingChoice): Promise<Sound>;
  /** Those that belong to this computer. */
  shared(): SharedVoice[];
  /** Shows the voices of another computer, and gets the recordings that are new. `read` gets one. */
  mirror(voices: readonly SharedVoice[], read: (id: string) => Promise<Sound>): Promise<void>;
  /** Removes the copies from another computer, when it is not used any more. */
  forgetOthers(): Promise<void>;
  onChange(listener: () => void): void;
}

export async function startVoices(f1: Client, folder: string): Promise<Voices> {
  const voices = new Map<string, Voice>();
  const listeners: (() => void)[] = [];
  const changed = () => listeners.forEach((listener) => listener());
  const requiredVoice = (id: string) => {
    const voice = voices.get(id.startsWith(`${f1.name}/`) ? id.slice(f1.name.length + 1) : id);
    if (!voice) throw new F1Error("not-found", `There is no voice "${id}"`);
    return voice;
  };
  const outputsOf = ({ facts, seconds, mark, hasCleaned }: Voice) => ({
    text: { value: facts.text },
    language: { value: facts.language as Language },
    usesCleaned: { value: facts.usesCleaned },
    hasCleaned: { value: hasCleaned },
    isNormalized: { value: facts.isNormalized },
    seconds: { value: Math.round(seconds * 10) / 10 },
    isElsewhere: { value: mark !== undefined },
  });

  function start(id: string, given: Omit<Voice, "object">) {
    const voice = { ...given } as Voice;
    voices.set(id, voice);
    voice.object = f1.announce(id, {
      type: [speechVoice],
      name: voice.facts.name,
      persist: true,
      outputs: outputsOf(voice),
      ...(voice.mark === undefined && {
        onCall: {
          async change({ name, text, language, usesCleaned, isNormalized }) {
            if (usesCleaned && !voice.hasCleaned) throw new F1Error("invalid", "There is no recording without noise");
            // First, so that the models never look for a file that is not there yet.
            if (isNormalized && !voice.facts.isNormalized) await writeNormalized(voice.folder);
            voice.facts = {
              name: name === undefined ? voice.facts.name : nameFrom(name, "A voice"),
              text: text === undefined ? voice.facts.text : requiredText(text),
              language: language ?? voice.facts.language,
              usesCleaned: usesCleaned ?? voice.facts.usesCleaned,
              isNormalized: isNormalized ?? voice.facts.isNormalized,
            };
            voice.object.patch({ name: voice.facts.name, outputs: outputsOf(voice) });
            changed();
          },
          remove: () => remove(id),
        },
      }),
    });
  }

  async function remove(id: string) {
    const voice = voices.get(id)!;
    voices.delete(id);
    voice.object.remove();
    changed();
    await rm(voice.folder, { recursive: true, force: true });
  }

  const placeOf = (id: string) => join(folder, "voices", id.replaceAll("/", "-"));

  for (const [id, { name, outputs }] of await savedObjects(f1, speechVoice.name)) {
    const value = (output: string) => outputs[output]?.value;
    const place = placeOf(id);
    const mark = await markIn(place);
    const facts = { name: name ?? id, text: String(value("text") ?? ""), language: String(value("language") ?? "en"), usesCleaned: value("usesCleaned") === true, isNormalized: value("isNormalized") === true };
    start(id, { facts, folder: place, hasCleaned: await Bun.file(recordingFile(place, { cleaned: true, normalized: false })).exists(), seconds: Number(value("seconds") ?? 0), ...(mark !== undefined && { mark }) });
    // Such as when F1 was brought back from a backup, in which the recordings are not.
    if (!(await Bun.file(recordingFile(place, { cleaned: false, normalized: false })).exists())) voices.get(id)!.object.patch({ outputs: { error: { value: ["Its recording is missing, so it cannot be used"] } } });
  }

  async function save(id: string, original: Sound, cleaned?: Sound, mark?: string) {
    const place = placeOf(id);
    await writeRecordings(place, original, cleaned);
    if (mark !== undefined) await Bun.write(join(place, "mark.txt"), mark);
    return place;
  }

  return {
    async add(facts, original, cleaned) {
      const checked = { ...facts, name: nameFrom(facts.name, "A voice"), text: requiredText(facts.text), usesCleaned: facts.usesCleaned && cleaned !== undefined };
      const id = idFrom("voice", checked.name, (each) => voices.has(each));
      start(id, { facts: checked, folder: await save(id, original, cleaned), hasCleaned: cleaned !== undefined, seconds: secondsOf(original) });
      changed();
      return `${f1.name}/${id}`;
    },
    recordingOf(id) {
      const voice = requiredVoice(id);
      return { recording: recordingFile(voice.folder, { cleaned: voice.facts.usesCleaned, normalized: voice.facts.isNormalized }), recordingText: voice.facts.text };
    },
    async soundOf(id, { cleaned, normalized }) {
      const voice = requiredVoice(id);
      // It is normalized here and not read, since a voice from before F1 could do that has no such file.
      const sound = readWav(await Bun.file(recordingFile(voice.folder, { cleaned: cleaned && voice.hasCleaned, normalized: false })).bytes());
      return normalized ? normalizedSound(sound) : sound;
    },
    shared: () =>
      [...voices].filter(([, { mark }]) => mark === undefined).map(([id, { facts: { name, text, language, usesCleaned, isNormalized }, seconds }]) => ({ id, name, text, language, mark: Bun.hash(JSON.stringify([name, text, language, usesCleaned, isNormalized, seconds])).toString(36) })),
    async mirror(given, read) {
      const wanted = new Map(given.map((voice) => [`elsewhere/${voice.id}`, voice]));
      for (const [id, { mark }] of [...voices]) if (mark !== undefined && wanted.get(id)?.mark !== mark) await remove(id);
      for (const [id, { id: theirs, name, text, language, mark }] of wanted) {
        if (voices.has(id)) continue;
        const sound = await read(theirs);
        start(id, { facts: { name, text, language, usesCleaned: false, isNormalized: false }, folder: await save(id, sound, undefined, mark), hasCleaned: false, seconds: secondsOf(sound), mark });
      }
    },
    async forgetOthers() {
      for (const [id, { mark }] of [...voices]) if (mark !== undefined) await remove(id);
    },
    onChange: (listener) => void listeners.push(listener),
  };
}

/** Only a copy from another computer has a mark. */
async function markIn(folder: string): Promise<string | undefined> {
  const file = Bun.file(join(folder, "mark.txt"));
  return (await file.exists()) ? await file.text() : undefined;
}

function requiredText(given: string): string {
  const text = given.trim();
  if (text === "") throw new F1Error("invalid", "The text of the recording is missing. The models need to know what is said in it");
  return text;
}
