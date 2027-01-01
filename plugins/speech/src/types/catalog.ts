/**
 * The models that the plugin knows, for the plugin server and the page. Each version of a model that somebody may want to choose is one of its own. What is needed
 * to install and run one is in `environments.ts` of the plugin server. How another one is added is in `docs/design/speech.md`.
 */

export type ModelTask = "speak" | "hear" | "clean";

export interface ModelDescription {
  readonly id: string;
  readonly title: string;
  readonly task: ModelTask;
  readonly description: string;
  /** Whether it needs a graphics card from NVIDIA, and not only the processor. */
  readonly needsGraphicsCard: boolean;
  /** Of all that is downloaded, in GB, with the packages that it is the first to need. */
  readonly downloads: number;
  readonly languages: string;
  /** Those that it knows, when they are few. Others are refused. */
  readonly onlyLanguages?: readonly string[];
  readonly licence: string;
  readonly licenceLink: string;
  /** Whether it follows a description of how something is said, such as "cheerful". */
  readonly takesStyle?: boolean;
  /** Whether it gives the sound only when all of it is made. A long text is then given to it in parts. */
  readonly givesAllAtOnce?: boolean;
  /** Whether it always has the same voice when none is chosen. Others choose one each time, so a text is not divided for them unless there is a voice. */
  readonly hasOwnVoice?: boolean;
  /** What can be written in the text. */
  readonly hint?: string;
}

export const catalog = [
  {
    id: "parakeet-v3", title: "Parakeet v3", task: "hear", description: "Turns speech into text, in 25 European languages", needsGraphicsCard: false, downloads: 0.5,
    languages: "25 European languages, with English and Danish", licence: "CC BY 4.0", licenceLink: "https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3",
  },
  {
    id: "parakeet-v2", title: "Parakeet v2", task: "hear", description: "Turns speech into text, only in English", needsGraphicsCard: false, downloads: 0.5,
    languages: "English", onlyLanguages: ["en"], licence: "CC BY 4.0", licenceLink: "https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2",
  },
  {
    id: "edda", title: "Edda v0.2", task: "hear", description: "Turns Danish speech into text, with far fewer mistakes than Parakeet. It is used when the language is Danish, and downloads 1.6 GB when OmniVoice is installed", needsGraphicsCard: true, downloads: 5,
    languages: "Danish", onlyLanguages: ["da"], licence: "Apache 2.0", licenceLink: "https://huggingface.co/danish-foundation-models/edda-v0.2",
  },
  {
    id: "voxcpm", title: "VoxCPM2", task: "speak", description: "Speaks with much expression, in the way that it is told to", needsGraphicsCard: true, downloads: 8,
    languages: "30 languages, with English and Danish", licence: "Apache 2.0", licenceLink: "https://huggingface.co/openbmb/VoxCPM2", takesStyle: true,
  },
  {
    id: "omnivoice", title: "OmniVoice", task: "speak", description: "Speaks more than 600 languages", needsGraphicsCard: true, downloads: 6,
    languages: "More than 600 languages, with English and Danish", licence: "CC BY-NC 4.0: not for commercial use", licenceLink: "https://huggingface.co/k2-fsa/OmniVoice", givesAllAtOnce: true, hint: "[laughter] and [sigh] can be written in the text",
  },
  {
    id: "pocket-tts-int8", title: "Pocket TTS", task: "speak", description: "Speaks fast without a graphics card, in English, with 100 million parameters", needsGraphicsCard: false, downloads: 0.1, hasOwnVoice: true,
    languages: "English", onlyLanguages: ["en"], licence: "CC BY 4.0", licenceLink: "https://huggingface.co/kyutai/pocket-tts",
  },
  {
    id: "dpdfnet", title: "DPDFNet", task: "clean", description: "Removes noise from a recording before a voice is made from it", needsGraphicsCard: false, downloads: 0.02,
    languages: "Any language", licence: "Apache 2.0", licenceLink: "https://huggingface.co/Ceva-IP/DPDFNet",
  },
] as const satisfies readonly ModelDescription[];

export type ModelId = (typeof catalog)[number]["id"];

/** Models that are gone, and what is used instead in what was saved with them. */
export const replacedModels: Readonly<Record<string, ModelId>> = { "pocket-tts": "pocket-tts-int8" };
export const currentModel = (id: string): string => (Object.hasOwn(replacedModels, id) ? replacedModels[id]! : id);

export const describedModel = (id: string): ModelDescription | undefined => catalog.find((model) => model.id === id);
export const modelsFor = (task: ModelTask): ModelDescription[] => catalog.filter((model) => model.task === task);

/** Whether a model knows a language, such as `da`. */
export const knowsLanguage = (model: string, language: string): boolean => describedModel(model)?.onlyLanguages?.includes(language) ?? true;

/** The order in which the models are tried, until somebody changes it in the settings. Those that are made for one other language than English are first, and those that need no graphics card are last. */
export const defaultOrder: { readonly speak: readonly ModelId[]; readonly hear: readonly ModelId[] } = { speak: ["voxcpm", "omnivoice", "pocket-tts-int8"], hear: ["edda", "parakeet-v3", "parakeet-v2"] };

/** The first model of a list that can be used and knows the language. Without one, it is any that can be used, or else the first that there is, so that somebody is told what is missing. */
export function firstModel(task: "speak" | "hear", order: readonly string[], canUse: (model: string) => boolean, language = "en"): string {
  const all = [...order, ...modelsFor(task).map(({ id }) => id)];
  return all.find((model) => canUse(model) && knowsLanguage(model, language)) ?? all.find((model) => knowsLanguage(model, language))!;
}

/** Whether a text can be said in several parts, one after the other, and still sound like one. */
export const canDivide = ({ model, voice }: { readonly model: string; readonly voice?: string }): boolean => Boolean(voice) || describedModel(model)?.hasOwnVoice === true;

/** The languages that can be chosen. The models know more. */
export const languages = [
  { value: "en", name: "English" },
  { value: "da", name: "Danish" },
  { value: "de", name: "German" },
  { value: "es", name: "Spanish" },
  { value: "fr", name: "French" },
  { value: "it", name: "Italian" },
  { value: "nl", name: "Dutch" },
  { value: "no", name: "Norwegian" },
  { value: "pl", name: "Polish" },
  { value: "pt", name: "Portuguese" },
  { value: "sv", name: "Swedish" },
] as const;
