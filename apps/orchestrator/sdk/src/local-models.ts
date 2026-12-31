import { defineType, pluginConfiguration, type Client } from "@f1/sdk";

/* A program that runs models and has the interface of OpenAI, such as Unsloth: its settings in Admin, which models it has, and why it refuses something. */

/** Where the program with the models is. It is given to the programs of the agents as it is. */
export interface ModelSettings {
  readonly address: string;
  /** Only some programs want one. Unsloth needs it to load another model than the one that is loaded. */
  readonly key?: string;
}

export const noAnswer = "The program with the models does not answer. Is it running, and is the address right?";

/** Announces the settings of a harness plugin for its models, and calls `onChange` with them at the start and each time they change. */
export function announceModelSettings(f1: Client, onChange: (settings: ModelSettings) => Promise<void>): void {
  f1.announce("models", {
    type: [
      defineType({
        name: `${f1.name}.models@1`,
        names: { one: "Program with models" },
        isSystem: true,
        description: "Where the program that runs the models is",
        config: {
          address: { valueType: "string@1", default: "http://127.0.0.1:8888/v1", name: "Address", description: "That of a program with the interface of OpenAI, such as Unsloth or LM Studio. It ends with /v1" },
          key: { valueType: "string@1", secret: true, name: "Key", description: "An API key, if the program wants one. Unsloth needs it to load another model than the one that is loaded" },
        },
      }),
      pluginConfiguration,
    ],
    name: "Program with models",
    async onConfig(config) {
      const key = config.key?.trim();
      await onChange({ address: oneAddress(config.address), ...(key && { key }) });
    },
  });
}

/**
 * The address that is used for the one that is set. `localhost` stands for two, `127.0.0.1` and `::1`. Bun connects to both and cuts the one that it does not need. On Windows, a
 * Python server such as that of Unsloth then accepts nothing more, and ends itself. A program that only has `::1` needs that as its address.
 */
export const oneAddress = (given: string): string => given.trim().replace(/\/$/, "").replace(/^(https?:\/\/)localhost(?=[:/]|$)/i, "$1127.0.0.1");

export interface KnownModel {
  readonly id: string;
  /** How many tokens there is room for, if the program says so. */
  readonly contextSize?: number;
}

export const headersOf = ({ key }: ModelSettings) => ({ "content-type": "application/json", ...(key && { authorization: `Bearer ${key}` }) });

/** Those that can use tools, the loaded one first. */
export async function listModels(settings: ModelSettings): Promise<KnownModel[]> {
  const response = await fetch(`${settings.address}/models`, { headers: headersOf(settings), signal: AbortSignal.timeout(10_000) }).catch(() => {
    throw new Error(noAnswer);
  });
  if (!response.ok) throw new Error(`The program with the models gave ${response.status} when it was asked for its list`);
  const { data } = (await response.json()) as { data: { id: string; loaded?: boolean; context_length?: number; max_context_length?: number; capabilities?: { tools?: boolean } }[] };
  return data
    .filter(({ capabilities }) => capabilities?.tools !== false)
    .sort((first, second) => Number(second.loaded ?? false) - Number(first.loaded ?? false))
    .map(({ id, context_length, max_context_length }) => ({ id, contextSize: context_length ?? max_context_length }));
}

/** Unsloth keeps to the loaded model for whoever has no key, and says so in its own words. */
export function whyRefused(status: number, answer: string, { key }: ModelSettings): string {
  const text = messageIn(answer);
  if (status === 401 || status === 403) return `The program with the models refused the key (${status}). Set it in Admin, under Configuration`;
  if ([400, 404].includes(status) && !key && /not loaded|no model is loaded/i.test(text)) return "The model is not loaded, and the program only loads another one for a request with a key. Set it in Admin, under Configuration, or load the model yourself";
  return `The model gave ${status}: ${text}`;
}

/** Such an answer is often JSON with a message for people. */
function messageIn(text: string): string {
  try {
    const { error } = JSON.parse(text) as { error?: { message?: string } | string };
    return ((typeof error === "string" ? error : error?.message) ?? text).slice(0, 500);
  } catch {
    return text.slice(0, 500);
  }
}
