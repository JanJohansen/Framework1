/** What a plugin server uses to ask models: a connection to the proxy of the plugin Model providers, which has the interface of OpenAI and adds the real key. */
import type { Client, LiveObject, Subscription } from "@f1/sdk";

/** The object that gives connections. */
export const proxyId = "model-providers/proxy";

/** Where models are asked, or why they cannot be. It is valid until the plugin Model providers stops, and is given to nobody but the program that asks. */
export interface ModelAccess {
  /** With the interface of OpenAI, such as `http://127.0.0.1:51234/v1`. */
  readonly address?: string;
  /** A temporary key, which is worth nothing elsewhere. */
  readonly key?: string;
  readonly problem?: string;
}

export interface KnownModel {
  /** With its model provider, such as `unsloth:unsloth/Qwen4-35B`. */
  readonly id: string;
  /** How many tokens there is room for, if the model provider says so. */
  readonly contextSize?: number;
  /** It may not be used unless somebody has chosen it. */
  readonly isOnlyWhenChosen: boolean;
}

export const notRunning = "The plugin Model providers is not running. An administrator can add or restart it in Admin";

export interface ModelAccessOptions {
  /** Called with the access at the start, when the plugin Model providers has started again, and when its models have changed. */
  onChange(access: ModelAccess): void;
  /** Finished before the first connection is asked for. It gets the outputs of the proxy. */
  beforeFirst?(outputs: LiveObject["outputs"]): Promise<void>;
}

/** Gets a connection, and a new one each time that one is needed. The role of the plugin needs the access level Change to the proxy. */
export function followModelAccess(f1: Client, { onChange, beforeFirst }: ModelAccessOptions): { /** Lets the model providers be asked again which models they have. */ lookAgain(): Promise<void> } {
  const proxy = f1.subscribe(proxyId) as Subscription<LiveObject | undefined>;
  let last: string | undefined;
  let number = 0;
  let before = beforeFirst;

  async function review() {
    const { online, outputs } = proxy.data ?? {};
    const run = online ? outputs?.run?.value : undefined;
    const now = JSON.stringify([run ?? null, run ? outputs?.models?.value : null]);
    if (now === last) return;
    last = now;
    // Only the latest counts, since the plugin can start again meanwhile.
    const mine = ++number;
    if (!run) return onChange({ problem: notRunning });
    try {
      const act = before;
      before = undefined;
      await act?.(outputs!);
      const access = (await f1.call(`${proxyId}:calls.connect`)) as ModelAccess;
      if (mine === number) onChange(access);
    } catch (error) {
      if (mine === number) onChange({ problem: (error as Error).message });
    }
  }
  proxy.ready.then(() => {
    proxy.onChange(() => void review());
    void review();
  }, (error: Error) => onChange({ problem: error.message }));

  return {
    async lookAgain() {
      await f1.call(`${proxyId}:calls.look`);
      // A connection that was refused before is asked for again.
      last = undefined;
      await review();
    },
  };
}

/** Where a request goes. Fails with the reason when models cannot be asked. */
export function requestTo({ address, key, problem }: ModelAccess, path: string): { url: string; headers: Record<string, string> } {
  if (!address) throw new Error(problem ?? "The connection to the model providers is not ready yet");
  return { url: `${address}${path}`, headers: { "content-type": "application/json", authorization: `Bearer ${key}` } };
}

/** Those that can use tools, in the order in which they are used when none is chosen. */
export async function listModels(access: ModelAccess): Promise<KnownModel[]> {
  const { url, headers } = requestTo(access, "/models");
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) }).catch(() => {
    throw new Error(notRunning);
  });
  if (!response.ok) throw new Error(messageIn(await response.text()));
  const { data } = (await response.json()) as { data: { id: string; context_length?: number; only_when_chosen?: boolean; capabilities?: { tools?: boolean } }[] };
  return data.filter(({ capabilities }) => capabilities?.tools !== false).map(({ id, context_length, only_when_chosen }) => ({ id, contextSize: context_length, isOnlyWhenChosen: only_when_chosen === true }));
}

/** The models to try, in order: those that are chosen, or the first that may be used without being chosen. */
export function modelsToTry(chosen: readonly string[], known: readonly KnownModel[]): readonly string[] {
  if (chosen.length > 0) return chosen;
  const first = known.find(({ isOnlyWhenChosen }) => !isOnlyWhenChosen);
  if (!first) throw new Error("No model has been chosen, and no model provider may be used without being chosen");
  return [first.id];
}

/** The text for people in an answer that refuses something, which is often JSON. */
export function messageIn(text: string): string {
  try {
    const { error } = JSON.parse(text) as { error?: { message?: string } | string };
    return ((typeof error === "string" ? error : error?.message) ?? text).slice(0, 500);
  } catch {
    return text.slice(0, 500);
  }
}
