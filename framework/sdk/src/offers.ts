import { computed, inject, provide, type Component, type ComputedRef } from "vue";
import { offersPlace, type FindOffered } from "./templates.ts";

/** A finished part of a plugin that any other plugin can place in its own UI. Make one with `offerTemplate`. */
export interface Offer {
  /** The name of the template that stands for it, such as `explorer.properties@1`. */
  readonly template: string;
  readonly component: Component;
}

/**
 * Says that a component is what everybody sees who uses the template, wherever that is on the page:
 *
 *     export default definePluginUi({ offers: [offerTemplate(ObjectProperties, Properties)] });
 *
 * The template is in the SDK of the plugin, so that others know its name and its properties. It has no slots. The opposite is `fillTemplate`, where others
 * decide what a plugin shows.
 */
export function offerTemplate({ templateName }: { readonly templateName: string }, component: Component): Offer {
  return { template: templateName, component };
}

/** For the page: decides what the plugins offer to each other, in the order in which they were installed. Call it in `setup` of the page. */
export function provideOffers(offers: () => readonly Offer[]): void {
  const find: FindOffered = (templateName) => offers().find(({ template }) => template === templateName)?.component;
  provide(offersPlace, find);
}

/** Whether a plugin that is there offers this right now, for a part of the page that is of no use without it. Call it in `setup`. */
export function useIsOffered({ templateName }: { readonly templateName: string }): ComputedRef<boolean> {
  const find = inject<FindOffered>(offersPlace, () => undefined);
  return computed(() => find(templateName) !== undefined);
}
