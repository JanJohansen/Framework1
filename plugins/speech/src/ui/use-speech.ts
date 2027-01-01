import { computed } from "vue";
import type { LiveObject, Subscription, TypeReference } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { catalog, describedModel, type ModelDescription } from "../types/catalog.ts";
import { snippet, speechModel, speechToText, speechVoice, textToSpeech, type Manner, type ModelState, type RealModelState, type UsedModel } from "../types/index.ts";

export interface ShownModel extends ModelDescription {
  readonly state: ModelState;
  readonly progress?: string;
  readonly problem?: string;
}
export interface ShownVoice {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly language: string;
  readonly usesCleaned: boolean;
  readonly hasCleaned: boolean;
  readonly isNormalized: boolean;
  readonly seconds: number;
  /** Whether it belongs to the computer with the models, where it is changed. */
  readonly isElsewhere: boolean;
}
export interface ShownNode extends Required<Manner> {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly problem?: string;
  /** The state of its model. A snippet has none, and that of an older F1 on another computer is not known. */
  readonly modelState?: RealModelState;
  /** Which model was used the last time, and why it was not the chosen one. */
  readonly used: Partial<UsedModel>;
}
export interface ShownSnippet extends ShownNode {
  readonly text: string;
}

/** A name that is not used, which can be changed afterwards. */
export function freeName(name: string, others: readonly { readonly name: string }[]): string {
  let number = 1;
  while (others.some((other) => other.name === (number === 1 ? name : `${name} ${number}`))) number++;
  return number === 1 ? name : `${name} ${number}`;
}

/** A model that can be used now, although it may have to be loaded first. */
export const isUsable = ({ state }: ShownModel) => state !== "not-installed" && state !== "installing";

/** What the plugin server has: its models, voices and what is used in flows, and whether this browser may change them. It is followed while the component is there. Call it in `setup`. */
export function useSpeech() {
  const f1 = useF1();
  const listed = (type: TypeReference, ...outputs: string[]) => {
    const found = f1.subscribe({ type }, [...outputs, "error"].map((output) => `outputs.${output}`)) as unknown as Subscription<Record<string, LiveObject> | undefined>;
    return {
      ready: found.ready,
      objects: computed(() =>
        Object.entries(found.data ?? {})
          .map(([id, { name, outputs: values }]) => ({ id, name: name ?? id, value: (output: string) => values?.[output]?.value as any }))
          .sort((first, second) => first.name.localeCompare(second.name)),
      ),
    };
  };
  const manner = ["model", "voice", "style", "language"];
  const models = listed(speechModel, "state", "progress");
  const voices = listed(speechVoice, "text", "language", "usesCleaned", "hasCleaned", "isNormalized", "seconds", "isElsewhere");
  const snippets = listed(snippet, "text", "isSpeaking", "usedModel", "fallbackReason", ...manner);
  const speaking = listed(textToSpeech, "isSpeaking", "modelState", "usedModel", "fallbackReason", ...manner);
  const hearing = listed(speechToText, "isListening", "modelState", "usedModel", "fallbackReason", "model");
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const lists = [models, voices, snippets, speaking, hearing];
  const isLoaded = computed(() => models.objects.value.length > 0);

  type Listed = (typeof models.objects.value)[number];
  const nodeOf = ({ id, name, value }: Listed, active: string): ShownNode => ({
    id, name, isActive: value(active) === true, problem: value("error")?.[0], modelState: value("modelState") ?? undefined, used: { model: value("usedModel") ?? undefined, fallbackReason: value("fallbackReason") ?? undefined }, model: value("model") ?? "", voice: value("voice") ?? "", style: value("style") ?? "", language: value("language") ?? "en",
  });

  return {
    isLoaded,
    /** When all that there was from the start has come. */
    ready: Promise.all(lists.map(({ ready }) => ready)),
    /** F1 decides, but what it would refuse is not offered. */
    canChange: computed(() => me.data?.outputs?.administrator?.value === true && f1.connection === "connected"),
    /** In the order of the catalog. */
    models: computed<ShownModel[]>(() =>
      catalog.flatMap(({ id }) => {
        const found = models.objects.value.find((each) => each.id === `speech/${id}`);
        return found ? [{ ...describedModel(id)!, state: found.value("state") ?? "not-installed", progress: found.value("progress") ?? undefined, problem: found.value("error")?.[0] }] : [];
      }),
    ),
    voices: computed<ShownVoice[]>(() =>
      voices.objects.value.map(({ id, name, value }) => ({ id, name, text: value("text") ?? "", language: value("language") ?? "en", usesCleaned: value("usesCleaned") === true, hasCleaned: value("hasCleaned") === true, isNormalized: value("isNormalized") === true, seconds: value("seconds") ?? 0, isElsewhere: value("isElsewhere") === true })),
    ),
    snippets: computed<ShownSnippet[]>(() => snippets.objects.value.map((each) => ({ ...nodeOf(each, "isSpeaking"), text: each.value("text") ?? "" }))),
    /** The instances of text to speech. */
    speaking: computed<ShownNode[]>(() => speaking.objects.value.map((each) => nodeOf(each, "isSpeaking"))),
    /** The instances of speech to text. */
    hearing: computed<ShownNode[]>(() => hearing.objects.value.map((each) => nodeOf(each, "isListening"))),
  };
}
export type Speech = ReturnType<typeof useSpeech>;
