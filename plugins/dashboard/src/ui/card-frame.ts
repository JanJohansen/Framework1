import { inject, provide, type InjectionKey } from "vue";
import type { Card, ObjectCard } from "../types/layout.ts";
import type { ShownObject } from "./use-object.ts";

/** What everything on a card with an object has in common, also inside the look of a plugin. */
export interface CardFrame {
  readonly card: Card & ObjectCard;
  readonly shown: ShownObject;
  /** What is wrong with the look that the card would have had. */
  readonly lookProblem: string | undefined;
}

const key: InjectionKey<CardFrame> = Symbol("card");
export const provideCard = (frame: CardFrame) => provide(key, frame);
export const useCard = () => inject(key)!;
