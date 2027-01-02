import { modelProviderType, modelText } from "@f1/model-providers-sdk";
import { useF1 } from "@f1/sdk/vue";

/** Writes a model for people, such as "unsloth/Qwen4-35B, Unsloth". Call it in `setup`. */
export function useModelText(): (model: string) => string {
  const providers = useF1().subscribe({ type: modelProviderType }, ["name"]);
  return (model) => modelText(model, providers.data as Record<string, { name?: string }>);
}
