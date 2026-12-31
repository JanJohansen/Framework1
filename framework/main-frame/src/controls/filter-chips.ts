/** What the row of filters shows, and what a click on a value changes. Only plain functions, which `FilterChips.vue` uses. */
import type { ChosenFilters, Filter } from "@f1/sdk/vue";

export interface Chip {
  readonly filter: Filter;
  /** The values that are chosen. It is empty when the filter is not used, also when it has its usual value. */
  readonly chosen: readonly string[];
}

/** How many are seen although they are not used. */
const seenAtFirst = 2;
/** How many of the chosen values a chip names. */
const named = 2;

/** The chips that are always seen, and those behind "More filters", each in the order that they were given. */
export function chipsOf(filters: readonly Filter[], chosen: ChosenFilters): { always: Chip[]; more: Chip[] } {
  const useful = filters.map((filter): Chip => ({ filter, chosen: chosen[filter.key] ?? [] })).filter(({ filter, chosen }) => chosen.length > 0 || filter.values.length > 1);
  const isAlwaysSeen = ({ filter, chosen }: Chip, index: number) => index < seenAtFirst || chosen.length > 0 || filter.usual !== undefined;
  const more = useful.filter((chip, index) => !isAlwaysSeen(chip, index));
  return more.length < 2 ? { always: useful, more: [] } : { always: useful.filter(isAlwaysSeen), more };
}

/** What a chip says after its title. One that is gone, such as a room without anything in it, is called what its value is. */
export function chosenText({ values, usual }: Filter, chosen: readonly string[]): string {
  const shown = chosen.length === 0 && usual !== undefined ? [usual] : chosen;
  const names = shown.map((value) => values.find((each) => each.value === value)?.name ?? value);
  return names.length > named ? `${names.slice(0, named).join(", ")} and ${names.length - named} more` : names.join(", ");
}

/** What is chosen after a click on a value. */
export function toggled({ key, several, usual }: Filter, all: ChosenFilters, value: string): ChosenFilters {
  const { [key]: before = [], ...others } = all;
  const isChosen = before.includes(value);
  const now = value === usual ? [] : isChosen ? before.filter((each) => each !== value) : several ? [...before, value] : [value];
  return now.length > 0 ? { ...all, [key]: now } : others;
}
