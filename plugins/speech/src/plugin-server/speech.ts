import { F1Error, defineType, pluginConfiguration, type Client } from "@f1/sdk";
import { defaultOrder } from "../types/catalog.ts";
import { hearingModels, speakingModels, textToSpeechId } from "../types/index.ts";
import { createChoosingEngine, type ListedTask } from "./choosing.ts";
import type { Engine } from "./engine.ts";
import type { Runtime } from "./environments.ts";
import { messageOf, missingModelText, startModels } from "./models.ts";
import { startNodes } from "./nodes.ts";
import { serverAddress, shareSpeech, useOtherComputer, usualPort, type OtherComputer } from "./sharing.ts";
import type { Clock } from "./speaking.ts";
import { startStudio } from "./studio.ts";
import { startVoices } from "./voices.ts";

const minute = 60_000;

export const settingsType = defineType({
  name: "speech.settings@1",
  isSystem: true,
  description: "Where the models run, and who may use them",
  config: {
    textToSpeech: { valueType: textToSpeechId, name: "Read aloud with", description: "The text to speech that is used for agents that have none of their own. Without one, the first model in the list that can be used speaks English" },
    speakingModels: { valueType: speakingModels, default: [...defaultOrder.speak], name: "Models that speak", description: "When the chosen model cannot be loaded, such as when the graphics card is full, the first of these that can be used and knows the language is used" },
    hearingModels: { valueType: hearingModels, default: [...defaultOrder.hear], name: "Models that hear", description: "When the chosen model cannot be loaded, or none is chosen, the first of these that can be used and knows the language is used" },
    unloadAfter: { valueType: { type: "number@1", min: 1, max: 1440, unit: "min" }, default: 10, name: "Unload after", description: "How long a model that nobody uses stays in the memory" },
    otherAddress: { valueType: "string@1", name: "Address of the other computer", description: "Where the models run, such as 192.168.1.20:4310, when it is not here. Leave it empty to run them on this computer" },
    sharePort: { valueType: { type: "number@1", min: 1, max: 65535 }, default: usualPort, name: "Port for others", description: "Where other computers use the models of this one. Other programs do so at the address of this computer with this port and /v1, as they do with OpenAI. It is only open when a key is set and no other computer is used" },
    key: { valueType: "string@1", secret: true, name: "Key", description: "Any text, the same on both computers. Whoever has it can use the models and the voices" },
  },
});

export interface SpeechOptions {
  readonly f1: Client;
  /** Where the recordings and the models are. */
  readonly folder: string;
  readonly runtime: Runtime;
  readonly clock: Clock;
  /** In milliseconds, for how long it waits before it asks the other computer again. */
  readonly retryTimes: readonly number[];
}

/** Starts all of the plugin. Returns what ends it, also the programs with the models. */
export async function startSpeech({ f1, folder, runtime, clock, retryTimes }: SpeechOptions): Promise<{ stop(): Promise<void>; sharedPort(): number | undefined }> {
  const models = await startModels(f1, runtime, 10 * minute);
  const voices = await startVoices(f1, folder);
  let other: OtherComputer | undefined;
  let shared: ReturnType<typeof shareSpeech> | undefined;
  models.onChange(() => shared?.change());
  voices.onChange(() => shared?.change());

  /** The voices of the other computer have another ID here. */
  const isTheirs = (voice: string) => voice.startsWith(`${f1.name}/elsewhere/`);
  const theirId = (voice: string) => voice.slice(`${f1.name}/elsewhere/`.length);

  const engine: Engine = {
    async *speak(utterance, signal, recording) {
      const { model, voice } = utterance;
      if (!recording && other?.canUse(model) && (!voice || isTheirs(voice))) return yield* other.speak({ ...utterance, ...(voice && { voice: theirId(voice) }) }, signal);
      if (!models.canUse(model)) throw new F1Error("not-found", missingModelText(model));
      yield* models.speak(utterance, signal, recording ?? (voice ? voices.recordingOf(voice) : undefined));
    },
    async hear(model, sound) {
      if (other?.canUse(model)) return other.hear(model, sound);
      if (!models.canUse(model)) throw new F1Error("not-found", missingModelText(model));
      return models.hear(model, sound);
    },
    stateOf: (model) => (other?.canUse(model) ? other : models).stateOf(model),
    load: (model) => (other?.canUse(model) ? other : models).load(model),
  };
  let order: Readonly<Record<ListedTask, readonly string[]>> = defaultOrder;
  const choosing = createChoosingEngine({ engine, canUse: (model) => other?.canUse(model) === true || models.canUse(model), order: (task) => order[task] });
  const showProblem = (text: string | undefined) => f1.plugin.patch({ outputs: { error: { value: text === undefined ? [] : [text] } } });

  const nodes = await startNodes(f1, choosing, clock);
  models.onChange(nodes.showModelStates);
  await startStudio({
    f1, folder, engine: choosing, models, voices, nodes,
    requireOwnVoices() {
      if (other) throw new F1Error("not-allowed", "The voices belong to the computer with the models. Make them there, and they are here too");
    },
  });

  async function apply({ speakingModels: speak, hearingModels: hear, unloadAfter, otherAddress, sharePort, key: givenKey }: { speakingModels: readonly string[]; hearingModels: readonly string[]; unloadAfter: number; otherAddress?: string; sharePort: number; key?: string }) {
    order = { speak, hear };
    const key = givenKey?.trim();
    models.unloadAfter(unloadAfter * minute);
    other?.stop();
    await shared?.stop();
    other = shared = undefined;
    showProblem(undefined);
    const address = otherAddress?.trim() ? serverAddress(otherAddress) : undefined;
    if (address) {
      if (!key) throw new Error("The key is missing. It is the same as on the other computer");
      const onModels = (ids: ReadonlySet<string>) => {
        models.showElsewhere(ids);
        nodes.showModelStates();
      };
      other = useOtherComputer({ address, key, retryTimes, onModels, onVoices: voices.mirror, onProblem: showProblem });
      return;
    }
    await voices.forgetOthers();
    if (!key) return;
    try {
      shared = shareSpeech({ port: sharePort, key, models, voices });
    } catch (error) {
      throw new Error(`The port ${sharePort} for others cannot be opened: ${messageOf(error)}`);
    }
  }
  /** One after the other, so that the port is closed before it is opened again. */
  let applying = Promise.resolve();
  f1.announce("settings", {
    type: [settingsType, pluginConfiguration],
    name: "Speech",
    onConfig(config) {
      const applied = applying.then(() => apply(config));
      applying = applied.catch(() => {});
      return applied;
    },
  });

  return {
    sharedPort: () => shared?.port,
    async stop() {
      other?.stop();
      await shared?.stop();
      await models.stop();
    },
  };
}
