import { F1Error, nameFrom, type Client, type IncomingStream, type LiveObject } from "@f1/sdk";
import { currentModel } from "../types/catalog.ts";
import { earlierNames, snippet, speechToText, textToSpeech, type Manner, type UsedModel } from "../types/index.ts";
import type { ChoosingEngine, ListedTask } from "./choosing.ts";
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
  /** Passes on the states of the models, which belong to the models. To be called when one of them has changed. */
  showModelStates(): void;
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

/** Shows which model was used. The reason is removed when it is the one that was chosen. */
const outputsOfUsed = ({ model, fallbackReason }: UsedModel) => ({ usedModel: { value: model }, fallbackReason: fallbackReason === undefined ? null : { value: fallbackReason } });

export async function startNodes(f1: Client, engine: ChoosingEngine, clock: Clock): Promise<Nodes> {
  const taken = new Set<string>();
  const newId = (what: string, name: string) => {
    const id = idFrom(what, name, (each) => taken.has(each));
    taken.add(id);
    return id;
  };
  /** Shows the state of its model on each text to speech and speech to text, by their IDs. */
  const shownModelStates = new Map<string, () => void>();
  /** The output is removed when the state is not known. */
  function modelStateOf(model: string) {
    const state = engine.stateOf(model);
    return { modelState: state ? { value: state } : null };
  }
  /** The same for an object that is announced, which has nothing to remove yet. */
  function firstModelStateOf(model: string) {
    const { modelState } = modelStateOf(model);
    return modelState ? { modelState } : {};
  }
  /** Tells whoever asked when it fails, and also shows it on the object, since a flow is not told. */
  async function loadModel(task: ListedTask, { model, language }: Named & { model: string }, patch: (outputs: object) => void) {
    try {
      patch({ ...outputsOfUsed(await engine.load(task, model, language)), error: { value: [] } });
    } catch (error) {
      patch({ error: { value: [messageOf(error)] } });
      throw error;
    }
  }
  /** What a text to speech and a snippet tell about what they say. */
  const showing = (patch: (outputs: object) => void, finished: () => void) => ({
    engine,
    clock,
    speaking: (isSpeaking: boolean) => patch({ isSpeaking: { value: isSpeaking } }),
    used: (model: UsedModel) => patch(outputsOfUsed(model)),
    finished,
    problem: (text: string | undefined) => patch({ error: { value: text === undefined ? [] : [text] } }),
  });

  function startTextToSpeech(id: string, name: string, first: Named) {
    taken.add(id);
    let manner = { ...first, model: first.model ?? engine.usualModel("speak") };
    const speaking = createSpeaking(showing((outputs) => object.patch({ outputs }), () => object.emit("finished")));
    const change = (changes: Named) => {
      manner = { ...manner, ...changes } as typeof manner;
      object.patch({ outputs: { ...outputsOf(manner), ...modelStateOf(manner.model) } });
    };
    const object = f1.announce<readonly [TextToSpeech], {}>(id, {
      type: [textToSpeech],
      name,
      persist: true,
      outputs: { isSpeaking: { value: false }, ...outputsOf(manner), ...firstModelStateOf(manner.model) },
      onInput: { model: (model) => change({ model }), voice: (voice) => change({ voice }), style: (style) => change({ style }), language: (language) => change({ language }) },
      onStreamOutput: { audio: speaking.connect },
      onCall: {
        say({ text }) {
          if (text.trim() !== "") speaking.say({ ...chosen(manner), text });
        },
        stop: speaking.stop,
        loadModel: () => loadModel("speak", manner, (outputs) => object.patch({ outputs })),
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "It") });
        },
        remove() {
          speaking.stop();
          taken.delete(id);
          shownModelStates.delete(id);
          object.remove();
        },
      },
    });
    shownModelStates.set(id, () => object.patch({ outputs: modelStateOf(manner.model) }));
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
    let model = first ?? engine.usualModel("hear");
    /** What was said first is told first. */
    let telling = Promise.resolve();
    const object = f1.announce(id, {
      type: [speechToText],
      name,
      persist: true,
      outputs: { isListening: { value: false }, model: { value: model as "parakeet-v3" }, ...firstModelStateOf(model) },
      onInput: {
        model(given) {
          model = given;
          object.patch({ outputs: { model: { value: given }, ...modelStateOf(given) } });
        },
      },
      onStreamInput: { audio: hear },
      onCall: {
        loadModel: () => loadModel("hear", { model }, (outputs) => object.patch({ outputs })),
        rename({ name: given }) {
          object.patch({ name: nameFrom(given, "It") });
        },
        remove() {
          taken.delete(id);
          shownModelStates.delete(id);
          object.remove();
        },
      },
    });
    shownModelStates.set(id, () => object.patch({ outputs: modelStateOf(model) }));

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
            const { text, ...used } = await engine.hear(model, sound);
            object.patch({ outputs: { ...outputsOfUsed(used), error: { value: [] } } as object });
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
    showModelStates() {
      for (const show of shownModelStates.values()) show();
    },
  };
}

function checkedSnippet({ name, text, ...manner }: Named & { name: string; text: string }): SnippetContent {
  if (text.trim() === "") throw new F1Error("invalid", "A snippet must have a text");
  return { name: nameFrom(name, "A snippet"), text: text.trim(), ...chosen(manner) };
}
