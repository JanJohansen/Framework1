/** What the page of another plugin uses to show the model providers and their models. The plugin Model providers provides what the templates show. */
import { defineTemplate } from "@f1/sdk/vue";

export { modelProviderType, modelText, partsOfModel } from "./models.ts";

/**
 * The list of model providers, with a button for a new one. `selected` is the key of the one that is open, or `new`. `onSelect` is given the same:
 *
 *     <ModelProviderList v-if="useIsOffered(ModelProviderList)" :selected="key" @select="(key) => open(key)" />
 */
export const ModelProviderList = defineTemplate<{ selected?: string; onSelect?: (key: string) => void }>("model-providers.list@1");

/** The settings and the models of the one that is selected, or the form for a new one. `onSelect` is given the key of one that has been made, and nothing when one has been removed. */
export const ModelProviderDetails = defineTemplate<{ selected: string; onSelect?: (key?: string) => void }>("model-providers.details@1");
