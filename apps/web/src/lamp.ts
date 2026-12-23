import type { light, Match } from "@f1/sdk";

/** What the page needs to know about each lamp. */
export const lampParts = ["inputs.on", "inputs.brightness", "outputs.on", "outputs.brightness", "outputs.error"] as const;

export type Lamp = Match<typeof light, (typeof lampParts)[number]>;
