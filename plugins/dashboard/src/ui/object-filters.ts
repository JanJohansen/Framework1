/** What `ObjectFilters.vue` turns what a group finds into, and back: the values that are chosen in the row of filters. */
import type { ChosenFilters } from "@f1/sdk/vue";
import type { GroupFind } from "../types/layout.ts";

const tagPrefix = "tag:";
/** The key of the filter for a tag, so that a tag that is called `type` is not mistaken for the type. */
export const keyOfTag = (tag: string) => tagPrefix + tag;

/** What is chosen in each filter. */
export function chosenOf({ type, owner, tags = {}, flow }: GroupFind): ChosenFilters {
  const chosen = Object.entries({ type, owner, flow }).flatMap(([key, value]) => (value === undefined ? [] : [[key, [value]] as const]));
  return Object.fromEntries([...chosen, ...Object.entries(tags).map(([tag, value]) => [keyOfTag(tag), [value]] as const)]);
}

/**
 * What is found after the user has changed the filters. A flow that is chosen leaves the owner out, since what a flow has comes from several places: its own sliders and graphs, and the lamps that they
 * are linked to.
 */
export function findFrom(chosen: ChosenFilters, before: GroupFind): GroupFind {
  const { type: [type] = [], owner: [owner] = [], flow: [flow] = [] } = chosen;
  const tags = Object.fromEntries(Object.entries(chosen).flatMap(([key, [value]]) => (key.startsWith(tagPrefix) && value !== undefined ? [[key.slice(tagPrefix.length), value]] : [])));
  const isNewFlow = flow !== undefined && flow !== before.flow;
  return {
    ...(type !== undefined && { type }),
    ...(owner !== undefined && !isNewFlow && { owner }),
    ...(Object.keys(tags).length > 0 && { tags }),
    ...(flow !== undefined && { flow }),
  };
}
