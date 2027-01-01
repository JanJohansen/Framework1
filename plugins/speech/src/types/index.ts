/** The types of the objects of the plugin. The plugin server announces them, and the UI reads them. */
import { defineType, defineValueType } from "@f1/sdk";
import { languages, modelsFor, type ModelDescription } from "./catalog.ts";

/** What all sound that the plugin makes is sent as, whatever the model gives, so that a link always fits. */
export const spokenFormat = { audio: "pcm-s16", sampleRate: 48000, channels: 1 } as const;
/** Sound that is to be heard can have any sample rate. */
export const heardFormat = { audio: "pcm-s16" } as const;

const spoken = { type: "audio@1", formats: [spokenFormat] } as const;
const heard = { type: "audio@1", formats: [heardFormat] } as const;
const text = "string@1";
/** The ID of a voice, or an empty text for that of the model. The page shows it as a list with the names. It is a text, so that a flow can link one to it. */
export const voiceId = defineValueType({ name: "speech.voice-id@1", valueType: "string@1", description: "The ID of a voice, which the page shows as a list of the voices" });
/** The ID of a text to speech. The page shows it as a list with the names. */
export const textToSpeechId = defineValueType({ name: "speech.text-to-speech-id@1", valueType: "string@1", description: "The ID of a text to speech, which the page shows as a list of them" });
/** Written here with their choices, since the lists in the settings have them too. */
const choicesOf = (models: readonly ModelDescription[]) => models.map(({ id, title }) => ({ value: id, name: title }));
const speakingModel = { type: "enum@1", choices: choicesOf(modelsFor("speak")) } as const;
const hearingModel = { type: "enum@1", choices: choicesOf(modelsFor("hear")) } as const;
/** Models in the order in which they are tried. The page shows them as a list whose order can be changed. */
export const speakingModels = defineValueType({ name: "speech.speaking-models@1", valueType: { type: "list@1", items: speakingModel }, description: "Models that speak, in the order in which they are tried" });
export const hearingModels = defineValueType({ name: "speech.hearing-models@1", valueType: { type: "list@1", items: hearingModel }, description: "Models that hear, in the order in which they are tried" });
const language = { type: "enum@1", choices: languages } as const;
const nameArgument = { valueType: { type: "string@1", maxLength: 80 }, name: "Name" } as const;

export type ModelState = "not-installed" | "installing" | "installed" | "loading" | "ready" | "elsewhere";
/** The state of a model on the computer that it runs on. */
export type RealModelState = Exclude<ModelState, "elsewhere">;
const realModelStates = [
  { value: "not-installed", name: "Not installed" },
  { value: "installing", name: "Installing" },
  { value: "installed", name: "Not loaded" },
  { value: "loading", name: "Loading" },
  { value: "ready", name: "Loaded" },
] as const;
const modelState = { type: "enum@1", choices: [...realModelStates, { value: "elsewhere", name: "On another computer" }] } as const;

export const speechModel = defineType({
  name: "speech.model@1",
  names: { one: "Speech model", several: "Speech models" },
  description: "A model that speaks, hears or removes noise",
  outputs: {
    state: { portType: "state", valueType: modelState, name: "State", description: "Whether it is installed, and whether it is in the memory" },
    progress: { portType: "state", valueType: text, name: "Progress", description: "What is done while it is installed" },
  },
  calls: {
    install: { name: "Install", description: "Downloads the model and what it needs, and installs it on the computer that F1 runs on", forAdministrators: true },
    uninstall: { name: "Uninstall", description: "Removes the files of the model", forAdministrators: true },
    load: { name: "Load", description: "Puts it in the memory, so that the first use of it is fast" },
    unload: { name: "Unload", description: "Gives its memory back to other programs" },
  },
});

export const speechVoice = defineType({
  name: "speech.voice@1",
  names: { one: "Voice", several: "Voices" },
  description: "A voice that was made from a recording, which every model that speaks can use",
  outputs: {
    text: { portType: "state", valueType: text, name: "Text", description: "What is said in the recording" },
    language: { portType: "state", valueType: language, name: "Language", description: "The language of the recording" },
    usesCleaned: { portType: "state", valueType: "boolean@1", name: "Without noise", description: "Whether the recording without noise is used, and not the original" },
    hasCleaned: { portType: "state", valueType: "boolean@1", name: "Has one without noise", description: "Whether there is a recording without noise" },
    isNormalized: { portType: "state", valueType: "boolean@1", name: "Normalized volume", description: "Whether the volume of the recording is normalized, so that it is neither too quiet nor too loud" },
    seconds: { portType: "state", valueType: { type: "number@1", unit: "s" }, name: "Length", description: "How long the recording is" },
    isElsewhere: { portType: "state", valueType: "boolean@1", name: "On another computer", description: "Whether it belongs to the computer that runs the models, and is changed there" },
  },
  calls: {
    change: {
      name: "Change",
      description: "Changes what is given",
      arguments: { name: { ...nameArgument, optional: true }, text: { valueType: text, optional: true }, language: { valueType: language, optional: true }, usesCleaned: { valueType: "boolean@1", optional: true }, isNormalized: { valueType: "boolean@1", optional: true } },
      forAdministrators: true,
    },
    remove: { name: "Remove", description: "Removes the voice and its recordings", forAdministrators: true },
  },
});

/** How something is said, which a text to speech and a snippet have in common. */
const manner = {
  model: { portType: "state", valueType: speakingModel, name: "Model", description: "Which model speaks" },
  voice: { portType: "state", valueType: voiceId, name: "Voice", description: "The ID of a voice, such as speech/voice/anna. Without one, the model uses a voice of its own" },
  style: { portType: "state", valueType: text, name: "Style", description: "How it is said, such as cheerful. Only VoxCPM2 follows it" },
  language: { portType: "state", valueType: language, name: "Language", description: "The language of the text" },
} as const;
const speaking = {
  audio: { portType: "stream", valueType: spoken, name: "Audio", description: "What is said. Link it to something that plays it" },
  isSpeaking: { portType: "state", valueType: "boolean@1", name: "Speaking", description: "Whether something is being said right now" },
  finished: { portType: "event", name: "Finished", description: "Something has been said to its end" },
} as const;

/** What a text to speech and a speech to text have in common about their model. */
const stateOfModel = {
  modelState: { portType: "state", valueType: { type: "enum@1", choices: realModelStates }, name: "Model state", description: "Whether the model is installed and loaded, also when it is on another computer. Empty when that computer does not tell" },
} as const;
/** Which model was used the last time, which is another than the chosen one when that could not be used. */
const usedModel = (valueType: typeof speakingModel | typeof hearingModel) =>
  ({
    usedModel: { portType: "state", valueType, name: "Model used", description: "Which model was used the last time. It is another than the chosen one when that could not be loaded" },
    fallbackReason: { portType: "state", valueType: text, name: "Why another model", description: "Why the chosen model was not used the last time. Empty when it was" },
  }) as const;
const loadingModel = {
  loadModel: { name: "Load model", description: "Loads the model, so that the first use of it is fast. Otherwise it is loaded when it is first used" },
} as const;

export const textToSpeech = defineType({
  name: "speech.text-to-speech@1",
  names: { one: "Text to speech", several: "Text to speech" },
  description: "Says the texts that it is given. What comes while something is said waits for its turn",
  inputs: manner,
  outputs: { ...speaking, ...manner, ...stateOfModel, ...usedModel(speakingModel) },
  calls: {
    say: { name: "Say", description: "Says a text", arguments: { text: { valueType: text, name: "Text" } } },
    stop: { name: "Stop", description: "Stops what is said, and forgets what waits" },
    ...loadingModel,
    rename: { name: "Rename", arguments: { name: nameArgument }, forAdministrators: true },
    remove: { name: "Remove", forAdministrators: true },
  },
});

export const snippet = defineType({
  name: "speech.snippet@1",
  names: { one: "Snippet", several: "Snippets" },
  description: "A text that is saved together with how it is said",
  outputs: { ...speaking, text: { portType: "state", valueType: text, name: "Text", description: "What is said" }, ...manner, ...usedModel(speakingModel) },
  calls: {
    say: { name: "Say it", description: "Says the text" },
    stop: { name: "Stop", description: "Stops what is said, and forgets what waits" },
    change: {
      name: "Change",
      description: "Replaces the text and how it is said",
      arguments: { name: nameArgument, text: { valueType: text }, model: { valueType: speakingModel }, voice: { valueType: voiceId, optional: true }, style: { valueType: text, optional: true }, language: { valueType: language, optional: true } },
      forAdministrators: true,
    },
    remove: { name: "Remove", forAdministrators: true },
  },
});

export const speechToText = defineType({
  name: "speech.speech-to-text@1",
  names: { one: "Speech to text", several: "Speech to text" },
  description: "Hears what is said, and tells it as text",
  inputs: {
    audio: { portType: "stream", valueType: heard, name: "Audio", description: "What is heard. The text comes when somebody has finished speaking" },
    model: { portType: "state", valueType: hearingModel, name: "Model", description: "Which model hears" },
  },
  outputs: {
    heard: { portType: "event", valueType: text, name: "Heard", description: "What was said" },
    isListening: { portType: "state", valueType: "boolean@1", name: "Listening", description: "Whether somebody speaks right now" },
    model: { portType: "state", valueType: hearingModel, name: "Model", description: "Which model hears" },
    ...stateOfModel,
    ...usedModel(hearingModel),
  },
  calls: { ...loadingModel, rename: { name: "Rename", arguments: { name: nameArgument }, forAdministrators: true }, remove: { name: "Remove", forAdministrators: true } },
});

/** What the types of the saved objects were called until 2026-12-31, by the name that they have now. */
export const earlierNames = { [textToSpeech.name]: "speech.speaker@1", [speechToText.name]: "speech.listener@1" } as const;

/** What the page asks for, which belongs to no single voice. Recordings and sound go through its streams, whose format names which one it is. */
export const studio = defineType({
  name: "speech.studio@1",
  isSystem: true,
  description: "Makes voices, snippets and what is used in flows, for the page Speech",
  inputs: { recording: { portType: "stream", valueType: "audio@1", name: "Recording", description: "A recording for a voice. The format has the ID that `record` gave" } },
  outputs: { sound: { portType: "stream", valueType: "audio@1", name: "Sound", description: "What `play` and `speak` have prepared. The format has the ID that they gave" } },
  calls: {
    record: { name: "Record", description: "Gives the ID for a recording that is to be sent", result: text, forAdministrators: true },
    prepare: {
      name: "Prepare a recording", description: "Removes the noise from a recording, and writes what is said in it", arguments: { recording: { valueType: text }, model: { valueType: hearingModel, optional: true }, language: { valueType: language, optional: true, description: "Decides which model is used when none is given" } }, result: "json@1", forAdministrators: true,
    },
    play: { name: "Play a recording", arguments: { recording: { valueType: text, optional: true }, voice: { valueType: voiceId, optional: true }, cleaned: { valueType: "boolean@1" }, normalized: { valueType: "boolean@1", optional: true } }, result: "json@1", forAdministrators: true },
    speak: {
      name: "Speak", description: "Says something to the one who asks, with a voice that is saved, or with a recording that is not saved yet",
      arguments: {
        text: { valueType: text }, model: { valueType: speakingModel }, voice: { valueType: voiceId, optional: true }, style: { valueType: text, optional: true }, language: { valueType: language, optional: true },
        recording: { valueType: text, optional: true }, recordingText: { valueType: text, optional: true }, cleaned: { valueType: "boolean@1", optional: true }, normalized: { valueType: "boolean@1", optional: true },
      },
      result: "json@1",
    },
    hear: { name: "Hear", description: "Writes what is said in a sound that is sent with the ID", arguments: { recording: { valueType: text }, model: { valueType: hearingModel, optional: true }, language: { valueType: language, optional: true, description: "Decides which model is used when none is given" } }, result: "json@1" },
    listen: { name: "Listen", description: "Gives the ID for a sound that is to be heard and then forgotten", result: text },
    saveVoice: { name: "Save a voice", arguments: { recording: { valueType: text }, name: nameArgument, text: { valueType: text }, language: { valueType: language }, usesCleaned: { valueType: "boolean@1" }, isNormalized: { valueType: "boolean@1", optional: true } }, result: text, forAdministrators: true },
    makeSnippet: {
      name: "Make a snippet", arguments: { name: nameArgument, text: { valueType: text }, model: { valueType: speakingModel }, voice: { valueType: voiceId, optional: true }, style: { valueType: text, optional: true }, language: { valueType: language, optional: true } }, result: text, forAdministrators: true,
    },
    makeTextToSpeech: { name: "Make text to speech", arguments: { name: nameArgument }, result: text, forAdministrators: true },
    makeSpeechToText: { name: "Make speech to text", arguments: { name: nameArgument }, result: text, forAdministrators: true },
  },
});

/** Which model was used, and why it is not the one that was chosen, when it is not. */
export interface UsedModel {
  readonly model: string;
  readonly fallbackReason?: string;
}

/** What `play` and `speak` return, the first without a model: what to put in the format, and what the sound is. */
export interface PreparedSound extends Partial<UsedModel> {
  readonly sound: string;
  readonly sampleRate: number;
}

/** What `hear` returns. */
export interface HeardText extends UsedModel {
  readonly text: string;
}

/** What `prepare` returns. */
export interface PreparedRecording {
  readonly text: string;
  readonly seconds: number;
  readonly isCleaned: boolean;
  /** What did not work or is not as it should be, for the user. */
  readonly problems: readonly string[];
}

/** How something is said. */
export interface Manner {
  readonly model: string;
  readonly voice?: string;
  readonly style?: string;
  readonly language?: string;
}
