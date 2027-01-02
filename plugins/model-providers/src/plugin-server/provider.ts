import { F1Error, nameFrom, type Client, type LiveObject } from "@f1/sdk";
import { messageIn } from "@f1/model-providers-sdk/connection";
import { providerType } from "../types/index.ts";
import { readAddress } from "./addresses.ts";

/** A model as its model provider lists it. */
export interface ListedModel {
  readonly id: string;
  readonly loaded?: boolean;
  readonly context_length?: number;
  readonly max_context_length?: number;
  readonly capabilities?: { readonly tools?: boolean };
}

/** One model provider. Get it with `startProvider`, which announces its object. Only this module knows its key. */
export interface Provider {
  readonly id: string;
  /** The last part of its ID. It is in front of the names of its models. */
  readonly key: string;
  readonly name: string;
  readonly isOn: boolean;
  readonly isUsedUnchosen: boolean;
  /** The loaded ones first. None while it cannot be reached. */
  readonly models: readonly ListedModel[];
  /** Why it cannot be used now. */
  readonly problem?: string;
  /** Asks for its models. Finished when it is known whether it answers. */
  look(): Promise<void>;
  /** Sends a request with the real key. Answers that refuse something are written for people, without the key. */
  send(path: string, body: string, signal: AbortSignal): Promise<Response>;
  configure(config: { address: string; isUsedUnchosen?: boolean }): Promise<void>;
  /** Stops asking. The object stays. */
  stop(): void;
}

export interface LookTimes {
  /** In milliseconds. How often one that answers is asked for its models. */
  readonly lookEvery: number;
  /** How long it waits before it asks one again that does not answer, longer each time. */
  readonly retryTimes: readonly number[];
}

export interface ProviderOptions extends LookTimes {
  readonly name: string;
  readonly isKeyMissing?: boolean;
  /** Its models, its name or its settings have changed. */
  onChange(): void;
  /** Fails when another one has the name. */
  requireFree(name: string): void;
  onRemoved(): void;
}

/** In milliseconds. */
const answerWithin = 10_000;

/** An answer of the proxy that refuses something, in the form of OpenAI. */
export const refusal = (status: number, message: string): Response => Response.json({ error: { message, type: "f1" } }, { status });

export function startProvider(f1: Client, key: string, { name: firstName, isKeyMissing: wasKeyMissing = false, lookEvery, retryTimes, onChange, requireFree, onRemoved }: ProviderOptions): Provider {
  let name = firstName;
  let isKeyMissing = wasKeyMissing;
  let settings: { address?: string; secret?: string; isOn: boolean; isUsedUnchosen: boolean } = { isOn: true, isUsedUnchosen: false };
  let models: readonly ListedModel[] = [];
  let problem: string | undefined = "It has not been set up yet";
  let attempts = 0;
  let isStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The look that goes on, so that two that are asked for at once are one. */
  let looking: { promise: Promise<void>; settings: typeof settings } | undefined;
  const configured = Promise.withResolvers<void>();

  const object = f1.announce(key, {
    type: [providerType],
    name,
    persist: true,
    outputs: { models: { value: [] }, isKeyMissing: { value: isKeyMissing } },
    async onConfig({ address, key: secret, isOn, isUsedUnchosen }) {
      const given = secret?.trim();
      settings = { isOn, isUsedUnchosen, ...(given && { secret: given }) };
      attempts = 0;
      if (given) isKeyMissing = false;
      try {
        if (address !== undefined) settings = { ...settings, address: readAddress(address) };
      } finally {
        void look().then(configured.resolve);
      }
    },
    onCall: {
      look: () => look(),
      rename({ name: wanted }) {
        const next = nameFrom(wanted, "A model provider");
        if (next.toLowerCase() !== name.toLowerCase()) requireFree(next);
        name = next;
        object.patch({ name });
        show();
      },
      async remove() {
        stop();
        // F1 keeps what is set for an object with the same ID that comes later, and that one is not to have the key.
        await f1.patch(object.id, { config: { address: null, key: null, isOn: null, isUsedUnchosen: null } });
        object.remove();
        onRemoved();
      },
    },
  });

  function look(): Promise<void> {
    if (looking?.settings === settings) return looking.promise;
    const mine = { settings, promise: ask(settings).finally(() => looking === mine && (looking = undefined)) };
    looking = mine;
    return mine.promise;
  }

  async function ask(used: typeof settings): Promise<void> {
    clearTimeout(timer);
    let found: readonly ListedModel[] = [];
    let isAnswering = false;
    let isKeyRefused = false;
    let why: string | undefined;
    if (!used.isOn) why = `The model provider ${name} is turned off`;
    else if (!used.address) why = `The model provider ${name} has no address that can be used`;
    else {
      try {
        // A redirect is not followed, so that the key goes nowhere else.
        const response = await fetch(`${used.address}/models`, { headers: headersOf(used), redirect: "manual", signal: AbortSignal.timeout(answerWithin) });
        isAnswering = true;
        isKeyRefused = [401, 403].includes(response.status);
        if (!response.ok) why = whyRefused(response.status, await response.text(), used);
        else found = readModels(await response.json());
      } catch {
        why = isAnswering ? `${name} did not answer with a list of models. Check that the address ends with /v1` : notAnswering();
      }
    }
    // It has been configured meanwhile, and another look tells about that.
    if (used !== settings || isStopped) return;
    [models, problem] = [found, why];
    show();
    if (!used.isOn || !used.address) return;
    attempts = why ? attempts + 1 : 0;
    // One that refuses the key could shut F1 out if it was asked again and again.
    if (!isKeyRefused) timer = setTimeout(() => void look(), why ? retryTimes[Math.min(attempts, retryTimes.length) - 1] : lookEvery);
  }

  function show() {
    const isAsked = settings.isOn && settings.address !== undefined;
    const errors = [...(isAsked && problem ? [problem] : []), ...(isKeyMissing ? ["The key was not moved from where it was set before. Set it again here"] : [])];
    object.patch({ outputs: { isReachable: { value: isAsked ? problem === undefined : null }, models: { value: models.map(({ id }) => id) }, isKeyMissing: { value: isKeyMissing }, error: { value: errors } } });
    onChange();
  }

  const notAnswering = () => `${name} does not answer. Is it running, and is the address right?`;

  function whyRefused(status: number, answer: string, { secret }: typeof settings): string {
    const text = secret ? messageIn(answer).replaceAll(secret, "…") : messageIn(answer);
    if (status === 401 || status === 403) return secret ? `${name} refused the key (${status}). Set another key of the model provider` : `${name} needs a key (${status}). Set the key of the model provider`;
    // Unsloth keeps to the loaded model for whoever has no key, and says so in its own words.
    if ([400, 404].includes(status) && !secret && /not loaded|no model is loaded/i.test(text)) return `The model is not loaded, and ${name} only loads another one for a request with a key. Set the key of the model provider, or load the model yourself`;
    return `${name} gave ${status}: ${text}`;
  }

  function stop() {
    isStopped = true;
    clearTimeout(timer);
  }

  return {
    id: object.id,
    key,
    get name() {
      return name;
    },
    get isOn() {
      return settings.isOn;
    },
    get isUsedUnchosen() {
      return settings.isUsedUnchosen;
    },
    get models() {
      return models;
    },
    get problem() {
      return problem;
    },
    look,
    async send(path, body, signal) {
      const used = settings;
      if (!used.isOn || !used.address) return refusal(503, problem ?? `The model provider ${name} cannot be used`);
      let response: Response;
      try {
        // A model can think for longer than the usual limit before its first word.
        response = await fetch(`${used.address}${path}`, { method: "POST", headers: headersOf(used), body, signal, redirect: "manual", timeout: false } as RequestInit);
      } catch (error) {
        if (signal.aborted) throw error;
        void look();
        return refusal(503, notAnswering());
      }
      if (problem) void look();
      if (response.ok) return new Response(response.body, { headers: { "content-type": response.headers.get("content-type") ?? "application/json" } });
      const message = whyRefused(response.status, await response.text(), used);
      // 401 is what the proxy itself says about a temporary key, and a redirect would be followed.
      return refusal(response.status < 400 || [401, 403].includes(response.status) ? 502 : response.status, message);
    },
    async configure(config) {
      await f1.patch(object.id, { config });
      await configured.promise;
      await look();
    },
    stop,
  };
}

const headersOf = ({ secret }: { secret?: string }) => ({ "content-type": "application/json", ...(secret && { authorization: `Bearer ${secret}` }) });

function readModels(answer: unknown): readonly ListedModel[] {
  const { data } = answer as { data: ListedModel[] };
  if (!Array.isArray(data)) throw new F1Error("invalid", "There is no list");
  return data.filter(({ id }) => typeof id === "string").sort((first, second) => Number(second.loaded ?? false) - Number(first.loaded ?? false));
}

/** What the object of a saved model provider says about it. */
export const savedProvider = ({ id, name, outputs }: LiveObject) => ({ key: id.slice(id.indexOf("/") + 1), name: name ?? id, isKeyMissing: outputs.isKeyMissing?.value === true });
