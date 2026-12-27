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
  /** How large it is when it is new, in pixels, where the user decides the size afterwards, such as a card on a dashboard. */
  readonly size?: { readonly width: number; readonly height: number };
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
export function fillTemplate({ templateName }: Template<any, any>, { type, title, size, component }: { type: TypeReference; title: string; size?: Fill["size"]; component: Component }): Fill {
  return { template: templateName, type: typeof type === "string" ? type : type.name, title, ...(size && { size }), component };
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

/** One look that a plugin has made for something with types, such as an object in the Explorer or a node in a flow. */
export interface Look extends AvailableFill {
  /** Tells it from the others. */
  readonly key: string;
  /** What the choice between them calls it: its title, and the plugin when two have the same. */
  readonly label: string;
}

/** What the user can choose instead of the look of a plugin. */
export const genericLook = "generic";

/**
 * The looks that fit something with these types, with the one to show first. The types are in the order of the object, with the most specific first. Of several
 * for the same type, that of the owner comes first, and then the plugin that was installed first, which is the order of `fills`.
 */
export function looksFor(types: readonly string[], owner: string, fills: readonly AvailableFill[]): Look[] {
  const found = types.flatMap((type) => {
    const fitting = fills.filter((fill) => fill.type === type);
    return [...fitting.filter(({ plugin }) => plugin === owner), ...fitting.filter(({ plugin }) => plugin !== owner)];
  });
  const isAlone = (title: string) => found.filter((other) => other.title === title).length === 1;
  return found.map((fill) => ({ ...fill, key: `${fill.plugin} ${fill.type} ${fill.title}`, label: isAlone(fill.title) ? fill.title : `${fill.title} (${fill.plugin})` }));
}

/** The look to show when the user has chosen this key. `undefined` is the generic one. A plugin whose look was chosen can be gone, and then it is as if nothing was chosen. */
export function chosenLook(looks: readonly Look[], chosen: string | undefined): Look | undefined {
  return chosen === genericLook ? undefined : (looks.find(({ key }) => key === chosen) ?? looks[0]);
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
