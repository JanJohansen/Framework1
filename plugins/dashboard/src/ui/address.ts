/** What the web address says about dashboards, such as `board-3` or `board-3:full`: which one is open, and whether it is shown without the frame of F1. */
import { boardsId } from "../types/layout.ts";

export interface BoardPlace {
  /** The ID of the dashboard. */
  readonly board?: string;
  readonly isFull?: true;
}

const prefix = boardsId.slice(0, boardsId.indexOf("/") + 1);

export function placeIn(path: string | undefined): BoardPlace {
  const [board, ...parts] = (path ?? "").split(":");
  return board ? { board: prefix + board, ...(parts.includes("full") && { isFull: true }) } : {};
}

export function pathOf({ board, isFull }: BoardPlace): string | undefined {
  return board === undefined ? undefined : board.slice(prefix.length) + (isFull ? ":full" : "");
}
