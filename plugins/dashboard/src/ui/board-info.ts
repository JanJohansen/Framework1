import { inject, provide, type InjectionKey } from "vue";
import type { Card, GroupCard } from "../types/layout.ts";
import type { GroupSection } from "./group.ts";

/** What the cards need to know about the rest of F1 and about how the dashboard is shown. The view knows it, and all of it is reactive. */
export interface BoardInfo {
  /** The dashboard fills the screen. */
  readonly isFull: boolean;
  /** What a card is called: the name from the user, or else what it shows. */
  nameOf(card: Card): string;
  /** Whether there is an object with this ID. It is so until the objects are here. */
  exists(object: string): boolean;
  /** What a group shows right now, or `undefined` until the objects are here. */
  sectionsOf(card: Card & GroupCard): readonly GroupSection[] | undefined;
}

const key: InjectionKey<BoardInfo> = Symbol("board");
export const provideBoardInfo = (info: BoardInfo) => provide(key, info);
export const useBoardInfo = () => inject(key)!;
