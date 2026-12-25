/** Which look the user has chosen for the objects in the Explorer. Which ones there are is decided by `looksFor` of the SDK, as for a node in a flow. */
import { shallowReactive } from "vue";
import { chosenLook, type Look } from "@f1/sdk/vue";

/**
 * What the user has chosen for each list of types: the key of a look, or `genericLook`. It is not saved, so that a look that was once turned off does
 * not stay forgotten.
 */
const chosenLooks = shallowReactive(new Map<string, string>());
const placeOf = (types: readonly string[]) => types.join(" ");

/** The look to show now for objects with these types. `undefined` is the generic one. */
export function lookFor(types: readonly string[], looks: readonly Look[]): Look | undefined {
  return chosenLook(looks, chosenLooks.get(placeOf(types)));
}

export function chooseLook(types: readonly string[], key: string): void {
  chosenLooks.set(placeOf(types), key);
}
