/* How a model and its model provider are written as one text, such as `unsloth:unsloth/Qwen4-35B`. It is what an agent definition saves. */

/** The name of the type of a model provider. Its ID ends with its key, such as `model-providers/unsloth`. */
export const modelProviderType = "model-provider@1";

export const modelOf = (provider: string, model: string): string => `${provider}:${model}`;

/** `provider` is missing in a text without one. The name of a model can have a colon too, as in Ollama, so whoever asks looks whether there is such a model provider. */
export function partsOfModel(text: string): { readonly provider?: string; readonly model: string } {
  const [, provider, model] = /^([a-z0-9-]+):(.+)$/.exec(text) ?? [];
  return provider && model ? { provider, model } : { model: text };
}

/** What people read: the model and the name of its model provider. `providers` are the instances of `modelProviderType` by their IDs. */
export function modelText(text: string, providers: Readonly<Record<string, { readonly name?: string } | undefined>>): string {
  const { provider, model } = partsOfModel(text);
  const found = provider === undefined ? undefined : Object.entries(providers).find(([id]) => id.slice(id.indexOf("/") + 1) === provider);
  return found ? `${model}, ${found[1]?.name ?? provider}` : text;
}
