/** The numbers of a gauge: from where to where it goes, and how much of it is filled. */
import { standardTypeOf, type AnyValueType } from "@f1/sdk";
import type { GaugeLimits } from "../types/layout.ts";

export function canBeGauge(valueType: unknown): boolean {
  return valueType !== undefined && ["number@1", "duration@1"].includes(standardTypeOf(valueType as AnyValueType).type);
}

/** The nearest of 1, 2, 5, 10, 20, 50 and so on that is not below the number. */
function roundAbove(number: number): number {
  const power = 10 ** Math.floor(Math.log10(number));
  return [1, 2, 5, 10].map((step) => step * power).find((round) => round >= number * (1 - 1e-9)) ?? 10 * power;
}

/** What a new gauge has until the user chooses something else. When the value type has no limits, there is some room above what the value is now. */
export function usualLimits(valueType: unknown, value: unknown): GaugeLimits {
  const { min, max, unit } = valueType === undefined ? ({} as Partial<ReturnType<typeof standardTypeOf>>) : standardTypeOf(valueType as AnyValueType);
  const highest = typeof value === "number" && value !== 0 ? roundAbove(Math.abs(value) * 1.5) : 100;
  const [low, high] = unit === "%" ? [0, 100] : [typeof value === "number" && value < 0 ? -highest : 0, highest];
  const from = typeof min === "number" ? min : typeof max === "number" && max <= low ? max - highest : low;
  const to = typeof max === "number" ? max : from >= high ? from + highest : high;
  return { min: from, max: to };
}

/** From 0 to 1. A value outside the limits still has its number, and the gauge is empty or full. */
export const shareOf = (value: number, { min, max }: GaugeLimits) => Math.min(1, Math.max(0, (value - min) / (max - min)));
