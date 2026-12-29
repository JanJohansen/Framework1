/** What a control needs to know from the value type that it is for. These are plain functions, tested without the page. */
import { standardTypeOf, type AnyValueType } from "@f1/sdk";

/** With more steps than this, a slider is too coarse to hit the value that one wants, such as a number of seconds up to a whole day. */
const mostSliderSteps = 5000;
/** With fewer steps than this, a slider can hardly be set to anything between its ends. */
const fewestSliderSteps = 20;

/** What the type of a number says about it. */
export interface NumberOptions {
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly unit?: string;
}

export function numberOptionsOf(valueType: AnyValueType): NumberOptions {
  const { min, max, step, unit } = standardTypeOf(valueType);
  return {
    ...(typeof min === "number" && { min }),
    ...(typeof max === "number" && { max }),
    ...(typeof step === "number" && { step }),
    ...(typeof unit === "string" && { unit }),
  };
}

/**
 * The limits and the step of a number that a slider fits. `undefined` when the type does not give both limits, or when there are too many steps between them.
 * Without a step in the type, it is 1, or as fine as is needed to reach the limits and to have at least some steps between them.
 */
export function sliderOf({ min, max, step }: NumberOptions): { min: number; max: number; step: number } | undefined {
  if (min === undefined || max === undefined) return undefined;
  const usual = [1, 0.1, 0.01].find((fine) => (max - min) / fine >= fewestSliderSteps && [min, max].every((limit) => isMultiple(limit, fine))) ?? 0.001;
  const chosen = step ?? usual;
  return (max - min) / chosen <= mostSliderSteps ? { min, max, step: chosen } : undefined;
}

/** Whether a number is a whole number of steps, as far as numbers in a computer are exact. */
function isMultiple(value: number, step: number): boolean {
  return Math.abs(value / step - Math.round(value / step)) < 1e-6;
}

/** The values that a choice accepts, in the order the type gives them. */
export function choicesOf(valueType: AnyValueType): { value: any; name?: string }[] {
  const { choices } = standardTypeOf(valueType);
  return Array.isArray(choices) ? choices : [];
}

/** What was typed in a box for a number. What is not a number is kept as it is, so that a check of the type can say why it is refused. */
export function numberFrom(text: string): number | string {
  const number = Number(text);
  return text.trim() !== "" && Number.isFinite(number) ? number : text;
}
