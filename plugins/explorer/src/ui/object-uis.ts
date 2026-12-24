/**
 * Which look an object has: the generic one, or one that a plugin has made for one of its types. The rules are plain functions, tested without the
 * page.
 */
import { shallowReactive } from "vue";
import type { AvailableFill } from "@f1/sdk/vue";

/** One look that a plugin has made for the object. */
export interface ObjectUi extends AvailableFill {
  /** Tells it from the others. */
  readonly key: string;
  /** What the choice between them calls it: its title, and the plugin when two have the same. */
  readonly label: string;
}

/**
 * The looks that fit the object, with the one to show first. The types are in the order of the object, with the most specific first. Of several
 * for the same type, that of the owner comes first, and then the plugin that was installed first, which is the order of `fills`.
 */
export function uisFor(types: readonly string[], owner: string, fills: readonly AvailableFill[]): ObjectUi[] {
  const found = types.flatMap((type) => {
    const fitting = fills.filter((fill) => fill.type === type);
    return [...fitting.filter(({ plugin }) => plugin === owner), ...fitting.filter(({ plugin }) => plugin !== owner)];
  });
  const isAlone = (title: string) => found.filter((other) => other.title === title).length === 1;
  return found.map((fill) => ({ ...fill, key: `${fill.plugin} ${fill.type} ${fill.title}`, label: isAlone(fill.title) ? fill.title : `${fill.title} (${fill.plugin})` }));
}

/** What the user can choose instead of the look of a plugin. */
export const genericLook = "generic";

/**
 * What the user has chosen for each list of types: the key of a look, or `genericLook`. It is not saved, so that a look that was once turned off does
 * not stay forgotten.
 */
const chosenLooks = shallowReactive(new Map<string, string>());
const placeOf = (types: readonly string[]) => types.join(" ");

/** The look to show now. `undefined` is the generic one. A plugin whose look was chosen can be gone, and then it is as if nothing was chosen. */
export function chosenUi(types: readonly string[], uis: readonly ObjectUi[]): ObjectUi | undefined {
  const chosen = chosenLooks.get(placeOf(types));
  return chosen === genericLook ? undefined : (uis.find(({ key }) => key === chosen) ?? uis[0]);
}

export function chooseLook(types: readonly string[], key: string): void {
  chosenLooks.set(placeOf(types), key);
}
