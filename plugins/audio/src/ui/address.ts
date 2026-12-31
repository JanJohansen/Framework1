import type { Seen } from "@f1/sdk/vue";

/** What the web address says about the view: which part is open, and in the overview which part of the drawing is seen, such as `overview:seen=120,-80,75`. That is the place in the middle of the window, with the zoom in percent. */
export const parts = [
  { value: "overview", name: "Overview" },
  { value: "groups", name: "Speaker groups" },
  { value: "players", name: "Players and files" },
  { value: "push-to-talk", name: "Push to talk" },
  { value: "browser", name: "This browser" },
] as const;
export type Part = (typeof parts)[number]["value"];

/** What cannot be understood opens the first part. */
export const partIn = (path = ""): Part => parts.find(({ value }) => value === path.split(":")[0])?.value ?? parts[0].value;

/** Somebody can have written anything by hand. Without it, all of the drawing is seen. */
export function seenIn(path = ""): Seen | undefined {
  const [x, y, percent] = (/:seen=(-?\d+),(-?\d+),(\d+)$/.exec(path)?.slice(1) ?? []).map(Number);
  return percent ? { x: x!, y: y!, zoom: percent / 100 } : undefined;
}
export const seenText = (seen: Seen | undefined): string => (seen ? `overview:seen=${Math.round(seen.x)},${Math.round(seen.y)},${Math.round(seen.zoom * 100)}` : "overview");
