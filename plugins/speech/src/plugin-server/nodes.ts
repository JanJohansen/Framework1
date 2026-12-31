import { F1Error, nameFrom, type Client, type IncomingStream, type LiveObject } from "@f1/sdk";
import { currentModel, modelsFor, type ModelDescription } from "../types/catalog.ts";
import { earlierNames, snippet, speechToText, textToSpeech, type Manner } from "../types/index.ts";
import type { Engine } from "./engine.ts";
import { idFrom, savedObjects } from "./ids.ts";
import { messageOf } from "./models.ts";
import { joined, secondsOf, withOneChannel } from "./sound.ts";
import { createSpeaking, type Clock } from "./speaking.ts";

/** A longer sound is heard in parts, so that one that never ends does not fill the memory. In seconds. */
const longestHeard = 300;
/** What is shorter is a click on the button and not speech. In seconds. */
const shortestHeard = 0.2;

/** What a snippet is made of. */
export interface SnippetContent extends Manner {
  readonly name: string;
  readonly text: string;
}

/** The objects that flows use: text to speech, speech to text, and the snippets. They are saved, and come back when the plugin starts. Get it from `startNodes`. */
export interface Nodes {
  /** Each returns the ID of the new object. */
  makeTextToSpeech(name: string): string;
  makeSpeechToText(name: string): string;
  makeSnippet(content: SnippetContent): string;
}

type TextToSpeech = typeof textToSpeech;
type Named = { [Name in keyof Manner]?: Manner[Name] | undefined };
type OutputsOfManner = { model: { value: "voxcpm" | "omnivoice" | "pocket-tts-int8" }; voice: { value: string }; style: { value: string }; language: { value: "en" } };

const outputsOf = ({ model = "voxcpm", voice = "", style = "", language = "en" }: Named) => ({ model: { value: model }, voice: { value: voice }, style: { value: style }, language: { value: language } }) as OutputsOfManner;
/** Without what is empty, which means that nothing has been chosen. */
const chosen = ({ model, voice, style, language }: Named): Manner => ({ model: model!, ...(voice && { voice }), ...(style && { style }), ...(language && { language }) });

function mannerIn({ outputs }: LiveObject): Named {
  const value = (output: string) => outputs[output]?.value as string | undefined;
  const model = value("model");
  return { model: model && currentModel(model), voice: value("voice"), style: value("style"), language: value("language") };
}

/** `usualModel` gives the model that a new object uses, which is one that is installed. */
export async function startNodes(f1: Client, engine: Engine, clock: Clock, usualModel: (models: readonly ModelDescription[]) => string): Promise<Nodes> {
  const taken = new Set<string>();
  const newId = (what: string, name: string) => {
    const id = idFrom(what, name, (each) => taken.has(each));
    taken.add(id);
    return id;
  };
  /** What a text to speech and a snippet tell about what they say. */
  const showing = (patch: (outputs: object) => void, finished: () => void) => ({
    engine,
    clock,
    speaking: (isSpeaking: boolean) => patch({ isSpeaking: { value: isSpeaking } }),
    finished,
    problem: (text: string | undefined) => patch({ error: { value: text === undefined ? [] : [text] } }),
  });

  function startTextToSpeech(id: string, name: string, first: Named) {
    taken.add(id);
    let manner = { ...first, model: first.model ?? usualModel(modelsFor("speak")) };
    const speaking = createSpeaking(showing((outputs) => object.patch({ outputs }), () => object.emit("finished")));
    const change = (changes: Named) => {
      manner = { ...manner, ...changes } as typeof manner;
      object.patch({ outputs: outputsOf(manner) });
    };
    const object = f1.announce<readonly [TextToSpeech], {}>(id, {
      type: [textToSpeech],
      name,
      persist: true,
      outputs: { isSpeaking: { value: false }, ...outputsOf(manner) },
      onInput: { model: (model) => change({ model }), voice: (voice) => change({ voice }), style: (style) => change({ style }), language: (language) => change({ language }) },
      onStreamOutput: { audio: speaking.connect },
      onCall: {
        say({ text }) {
          if (text.trim() !== "") speaking.say({ ...chosen(manner), text });
        },
        stop: speaking.stop,
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "It") });
        },
        remove() {
          speaking.stop();
          taken.delete(id);
          object.remove();
        },
      },
    });
  }

  function startSnippet(id: string, first: SnippetContent) {
    taken.add(id);
    let content = first;
    const speaking = createSpeaking(showing((outputs) => object.patch({ outputs }), () => object.emit("finished")));
    const object = f1.announce(id, {
      type: [snippet],
      name: first.name,
      persist: true,
      outputs: { isSpeaking: { value: false }, text: { value: first.text }, ...outputsOf(first) },
      onStreamOutput: { audio: speaking.connect },
      onCall: {
        say: () => speaking.say({ ...chosen(content), text: content.text }),
        stop: speaking.stop,
        change(given) {
          content = checkedSnippet(given);
          object.patch({ name: content.name, outputs: { text: { value: content.text }, ...outputsOf(content) } });
        },
        remove() {
          speaking.stop();
          taken.delete(id);
          object.remove();
        },
      },
    });
  }

  function startSpeechToText(id: string, name: string, first?: string) {
    taken.add(id);
    let model = first ?? usualModel(modelsFor("hear"));
    /** What was said first is told first. */
    let telling = Promise.resolve();
    const object = f1.announce(id, {
      type: [speechToText],
      name,
      persist: true,
      outputs: { isListening: { value: false }, model: { value: model as "parakeet-v3" } },
      onInput: {
        model(given) {
          model = given;
          object.patch({ outputs: { model: { value: given } } });
        },
      },
      onStreamInput: { audio: hear },
      onCall: {
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "It") });
        },
        remove() {
          taken.delete(id);
          object.remove();
        },
      },
    });

    function hear(stream: IncomingStream) {
      const { sampleRate, channels = 1 } = stream.format as { sampleRate?: number; channels?: number };
      if (typeof sampleRate !== "number") throw new F1Error("no-format", "The format does not say which sample rate the sound has");
      let pieces: Uint8Array[] = [];
      let seconds = 0;
      function finish() {
        if (pieces.length === 0) return;
        const sound = { data: withOneChannel(joined(pieces), channels), sampleRate: sampleRate! };
        pieces = [];
        const length = seconds;
        seconds = 0;
        object.patch({ outputs: { isListening: { value: false } } });
        if (length < shortestHeard) return;
        telling = telling.then(async () => {
          try {
            const text = await engine.hear(model, sound);
            object.patch({ outputs: { error: { value: [] } } });
            if (text.trim() !== "") object.emit("heard", text.trim());
          } catch (error) {
            object.patch({ outputs: { error: { value: [messageOf(error)] } } });
          }
        });
      }
      stream.onPiece(({ data, isEnd }) => {
        if (data.length > 0) {
          if (pieces.length === 0) object.patch({ outputs: { isListening: { value: true } } });
          pieces.push(data);
          seconds += secondsOf({ data, sampleRate }) / channels;
        }
        if (isEnd || seconds >= longestHeard) finish();
      });
      stream.onClosed(finish);
    }
  }

  for (const [id, object] of await savedObjects(f1, textToSpeech.name, earlierNames[textToSpeech.name])) startTextToSpeech(id, object.name ?? id, mannerIn(object));
  for (const [id, object] of await savedObjects(f1, speechToText.name, earlierNames[speechToText.name])) startSpeechToText(id, object.name ?? id, object.outputs.model?.value as string | undefined);
  for (const [id, object] of await savedObjects(f1, snippet.name)) startSnippet(id, { name: object.name ?? id, text: String(object.outputs.text?.value ?? ""), ...chosen(mannerIn(object)) });

  return {
    makeTextToSpeech(given) {
      const name = nameFrom(given, "It");
      const id = newId("text-to-speech", name);
      startTextToSpeech(id, name, { language: "en" });
      return `${f1.name}/${id}`;
    },
    makeSpeechToText(given) {
      const name = nameFrom(given, "It");
      const id = newId("speech-to-text", name);
      startSpeechToText(id, name);
      return `${f1.name}/${id}`;
    },
    makeSnippet(given) {
      const content = checkedSnippet(given);
      const id = newId("snippet", content.name);
      startSnippet(id, content);
      return `${f1.name}/${id}`;
    },
  };
}

function checkedSnippet({ name, text, ...manner }: Named & { name: string; text: string }): SnippetContent {
  if (text.trim() === "") throw new F1Error("invalid", "A snippet must have a text");
  return { name: nameFrom(name, "A snippet"), text: text.trim(), ...chosen(manner) };
}
