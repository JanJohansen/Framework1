/** How a dashboard gets into the room that there is for it. Only plain functions, which `BoardGrid.vue` uses. */
import { edge, type AspectRatio } from "../types/aspect-ratio.ts";
import { columnsFor, phoneColumns } from "../types/grid.ts";

export interface Room {
  readonly width: number;
  readonly height: number;
}

export interface Fitting {
  /** How much larger or smaller than its aspect ratio the dashboard is drawn. */
  readonly scale: number;
  readonly columns: number;
  /** How wide the dashboard is before it is made larger or smaller, with its edges. */
  readonly width: number;
  /** The dashboard would be far too small, so it has its real size, and the cards are placed in the width that there is. */
  readonly isPlacedAgain: boolean;
  /** The cards are below each other, in the order that they are read. */
  readonly isStacked: boolean;
}

/** With less, texts cannot be read and buttons cannot be hit. */
export const leastScale = 0.6;

/** A dashboard that is used fills the width. When there is far too little of it, the cards keep their real size, and get fewer columns when they have to. */
export function fittingFor(aspectRatio: AspectRatio, width: number): Fitting {
  const scale = width / aspectRatio.width;
  if (scale >= leastScale) return { scale, columns: aspectRatio.columns, width: aspectRatio.width, isPlacedAgain: false, isStacked: false };
  const columns = columnsFor(aspectRatio.columns, width - 2 * edge);
  return { scale: 1, columns, width, isPlacedAgain: true, isStacked: columns === phoneColumns && aspectRatio.columns !== phoneColumns };
}

/**
 * In the editor, all of the first screen is seen at once, as long as it can be read then. It is never wider than the room, and always has the columns that it is made for, since
 * the places could not be saved otherwise.
 */
export function fittingToEdit(aspectRatio: AspectRatio, room: Room): Fitting {
  const scale = Math.min(room.width / aspectRatio.width, Math.max(room.height / aspectRatio.height, leastScale));
  return { scale, columns: aspectRatio.columns, width: aspectRatio.width, isPlacedAgain: false, isStacked: false };
}

/** How high a dashboard is with its edges, when its cards end at `bottom`. What fits on the first screen never makes it scroll, also when it goes into the lower edge. */
export function heightWith(bottom: number, aspectRatio: AspectRatio): number {
  const end = edge + bottom;
  return end <= aspectRatio.height ? Math.min(aspectRatio.height, end + edge) : end + edge;
}
