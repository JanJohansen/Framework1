import type { light, Match } from "@f1/sdk";

/** What the page needs to know about each lamp. */
export const lampParts = ["inputs.on", "inputs.brightness", "outputs.on", "outputs.brightness", "outputs.error"] as const;

export type Lamp = Match<typeof light, (typeof lampParts)[number]>;

/** Whether the lamp says that it is on. It does not have to say anything. */
export const isOn = (lamp: Lamp): boolean => lamp.outputs.on?.value === true;
