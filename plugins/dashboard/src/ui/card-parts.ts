import { inject, onScopeDispose, provide, shallowReactive, type InjectionKey } from "vue";
import type { CardPart } from "../types/layout.ts";
import type { CardPort } from "../types/ports.ts";

/** What a card has that can be shown or hidden. Only the card knows it, since it is in the slots of its look. */
export interface PartsOfCard {
  /** The look fills the whole card, so there is nothing to choose. */
  readonly isWhole: boolean;
  readonly parts: readonly CardPart[];
  /** Those that can be chosen one by one. */
  readonly ports: readonly (CardPort & { /** Something short about it, such as how many cards of a group have it. */ readonly note?: string })[];
  /** The names of those that are shown right now. */
  readonly shown: readonly string[];
}

/** By the key of the card. */
type AllParts = Map<string, PartsOfCard>;
const placeOfParts: InjectionKey<AllParts> = Symbol("parts of the cards");

/** Gives how high a card has to be for all of it to be seen, in the pixels of the grid. */
type MeasureHeight = () => number | undefined;
const placeOfHeights: InjectionKey<Map<string, MeasureHeight>> = Symbol("heights of the cards");

/** For the view: how the cards inside it are measured, by their keys. One that has no height of its own, or is not drawn yet, is not there. Call it in `setup`. */
export function provideCardHeights(): Map<string, MeasureHeight> {
  const heights = shallowReactive(new Map<string, MeasureHeight>());
  provide(placeOfHeights, heights);
  return heights;
}

/** For a card: says how it is measured, or that it cannot be. Call this in `setup`. */
export function useTellHeight(key: string): (measure: MeasureHeight | undefined) => void {
  const all = inject(placeOfHeights, undefined);
  onScopeDispose(() => all?.delete(key));
  return (measure) => void (measure ? all?.set(key, measure) : all?.delete(key));
}

/** For the view: the cards inside it say here what they have, for the panel beside them. Call it in `setup`. */
export function provideCardParts(): AllParts {
  const parts: AllParts = shallowReactive(new Map());
  provide(placeOfParts, parts);
  return parts;
}

/** For a card: says what it has. Nothing happens when it says the same again, so that it can be called each time that the card is drawn. Call this in `setup`. */
export function useTellParts(key: string): (parts: PartsOfCard) => void {
  const all = inject(placeOfParts, undefined);
  let last = "";
  return (parts) => {
    const text = JSON.stringify(parts);
    if (text === last) return;
    last = text;
    all?.set(key, parts);
  };
}
