import { F1Error } from "@f1/sdk";
import { describedModel, firstModel, knowsLanguage } from "../types/catalog.ts";
import type { UsedModel } from "../types/index.ts";
import type { Engine, Utterance, VoiceRecording } from "./engine.ts";
import { messageOf } from "./models.ts";
import type { Sound } from "./sound.ts";

/** What has a list of models in the settings. */
export type ListedTask = "speak" | "hear";

/**
 * Speaks and hears for the nodes and the page, also when the model that was chosen cannot be loaded: it is tried first, and then those of the list in the settings that
 * know the language. Get it from `createChoosingEngine`.
 */
export interface ChoosingEngine extends Pick<Engine, "stateOf"> {
  /** Gives the sound in pieces. `onUsed` is called before the first one. Another model is only tried while nothing has been heard. */
  speak(utterance: Utterance, signal: AbortSignal, onUsed: (used: UsedModel) => void, recording?: VoiceRecording): AsyncIterable<Sound>;
  /** Without a language it is that of the model when it knows only one, and otherwise English. */
  hear(model: string, sound: Sound, language?: string): Promise<UsedModel & { readonly text: string }>;
  /** Loads the model before it is needed, or else the next one. */
  load(task: ListedTask, model: string, language?: string): Promise<UsedModel>;
  /** The first model of the list that can be used and knows the language, for what has none yet. */
  usualModel(task: ListedTask, language?: string): string;
}

export interface ChoosingOptions {
  /** What runs the models, each of them by its ID. */
  readonly engine: Engine;
  /** Whether a model can be used, here or on the other computer, although it may have to be loaded first. */
  canUse(model: string): boolean;
  /** The list in the settings, which can change at any time. */
  order(task: ListedTask): readonly string[];
}

export function createChoosingEngine({ engine, canUse, order }: ChoosingOptions): ChoosingEngine {
  /**
   * Tries one model after the other until one succeeds, and tells which. What was asked for wrongly is refused at once, since another model is not what is missing then.
   * When all fail, all reasons are told.
   */
  async function firstThatWorks<Result>(task: ListedTask, chosen: string, language: string, use: (model: string) => Promise<Result>, isStopped = () => false): Promise<{ result: Result; used: UsedModel }> {
    const others = order(task).filter((model) => model !== chosen && canUse(model) && knowsLanguage(model, language));
    const reasons: string[] = [];
    let firstError: unknown;
    for (const model of [chosen, ...others]) {
      try {
        const result = await use(model);
        return { result, used: { model, ...(reasons.length > 0 && { fallbackReason: reasons.join(". ") }) } };
      } catch (error) {
        if (isStopped() || (error instanceof F1Error && error.code === "invalid")) throw error;
        firstError ??= error;
        const message = messageOf(error);
        const title = describedModel(model)?.title ?? model;
        // Most messages begin with the model already.
        const reason = message.includes(title) ? message : `${title}: ${message}`;
        if (!reasons.includes(reason)) reasons.push(reason);
      }
    }
    throw reasons.length === 1 ? firstError : new F1Error("failed", reasons.join(". "));
  }

  return {
    stateOf: (model) => engine.stateOf(model),
    async *speak(utterance, signal, onUsed, recording) {
      const { result, used } = await firstThatWorks(
        "speak", utterance.model, utterance.language ?? "en",
        async (model) => {
          const pieces = engine.speak({ ...utterance, model }, signal, recording)[Symbol.asyncIterator]();
          return { pieces, first: await pieces.next() };
        },
        () => signal.aborted,
      );
      onUsed(used);
      const { pieces, first } = result;
      try {
        for (let next = first; !next.done; next = await pieces.next()) yield next.value;
      } finally {
        await pieces.return?.();
      }
    },
    async hear(model, sound, language = describedModel(model)?.onlyLanguages?.[0] ?? "en") {
      const { result, used } = await firstThatWorks("hear", model, language, (each) => engine.hear(each, sound));
      return { ...used, text: result };
    },
    load: async (task, model, language = describedModel(model)?.onlyLanguages?.[0] ?? "en") => (await firstThatWorks(task, model, language, (each) => engine.load(each))).used,
    usualModel: (task, language) => firstModel(task, order(task), canUse, language),
  };
}
