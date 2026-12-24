import { computed, inject, provide, type Component, type ComputedRef } from "vue";
import type { TypeReference } from "./define.ts";
import type { Template } from "./templates.ts";

/** What a plugin shows in a template of another plugin, for one type. Make one with `fillTemplate`. */
export interface Fill {
  /** The name of the template, such as `explorer.object@1`. */
  readonly template: string;
  /** The name of the type, such as `hue.lamp@1`. */
  readonly type: string;
  /** What the user calls this look, when there are several to choose from. */
  readonly title: string;
  readonly component: Component;
}

/**
 * Says that a component shows everything with this type where the plugin with the template shows it, such as an object in the Explorer. The
 * component fills the slots of the template, and leaves out those that are fine as they are:
 *
 *     export default definePluginUi({ fills: [fillTemplate(ObjectTemplate, { type: heatPump, title: "Heat pump", component: HeatPump })] });
 *
 * Which properties the component gets is said where the template is described. In the Explorer, it is the `id` of the object.
 */
export function fillTemplate({ templateName }: Template<any, any>, { type, title, component }: { type: TypeReference; title: string; component: Component }): Fill {
  return { template: templateName, type: typeof type === "string" ? type : type.name, title, component };
}

/** A fill of a plugin that is loaded. */
export interface AvailableFill extends Fill {
  /** The name of the plugin that it comes from. */
  readonly plugin: string;
  /**
   * Shows the component of the plugin, whose styles stay inside it. If that fails before anything is shown, it emits `failed` with the reason, and
   * something else has to be shown. If it fails later, the reason is shown above it.
   */
  readonly component: Component;
}

/** Where the page puts them. The name stays the same, since each plugin has its own copy of this code. */
const fillsPlace = "f1:fills@1";

/** For the page: decides what `useFills` finds, in the order in which the plugins were installed. Call it in `setup` of the page. */
export function provideFills(fills: () => readonly AvailableFill[]): void {
  provide(fillsPlace, fills);
}

/** For a plugin that has a template: what others show in it, in the order in which they were installed. It changes when a plugin comes or goes. Call it in `setup`. */
export function useFills({ templateName }: { readonly templateName: string }): ComputedRef<AvailableFill[]> {
  const fills = inject<() => readonly AvailableFill[]>(fillsPlace, () => []);
  return computed(() => fills().filter(({ template }) => template === templateName));
}
