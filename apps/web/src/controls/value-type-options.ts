/** What a control needs to know from the value type that it is for. These are plain functions, tested without the page. */
import { standardTypeOf, type AnyValueType } from "@f1/sdk";

/** With more steps than this, a slider is too coarse to hit the value that one wants, such as a number of seconds up to a whole day. */
const mostSliderSteps = 5000;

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

/** The lowest and highest value of a number that a slider fits. `undefined` when the type does not give both, or when there are too many between them. */
export function sliderBoundsOf({ min, max, step = 1 }: NumberOptions): { min: number; max: number } | undefined {
  if (min === undefined || max === undefined) return undefined;
  return (max - min) / step <= mostSliderSteps ? { min, max } : undefined;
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
