import type { ValueType } from "@f1/protocol";
import type { ValueTypeReference } from "./define.ts";
import { followValueType, ownControlOf } from "./known-value-types.ts";

/** One from a definition of your own, or one that was read from F1. */
export type AnyValueType = ValueTypeReference | ValueType;

/** A standard value type in its long form, with the options that it has, such as `{ type: "number@1", min: 0, unit: "%" }`. */
export interface StandardValueType {
  readonly type: string;
  readonly [option: string]: unknown;
}

/**
 * What a value type comes down to, so that a program that shows values has only one form to look at. A definition is followed to what it is based on, and so is a name on a page, which knows them all.
 * `rgb-color@1` is kept as it is, since a colour has a control and a look of its own. So is a name elsewhere, where nobody knows what is behind it.
 */
export function standardTypeOf(valueType: unknown): StandardValueType {
  const { names, last } = followValueType(valueType);
  if (names.includes(colorType)) return { type: colorType };
  if (typeof last === "string") return { type: last };
  return typeof last === "object" && last !== null ? (last as StandardValueType) : { type: "json@1" };
}

const colorType = "rgb-color@1";

/** What a user sets a value with. `own` is one that a plugin has made for its value type. */
export type ControlType = "switch" | "number" | "choice" | "color" | "text" | "own";

/** The control that fits a value type, which is the one that `ValueControl` shows. All but a text have a new value only when the user is done. */
export function controlFor(valueType: AnyValueType): ControlType {
  if (ownControlOf(valueType)) return "own";
  const { type, choices } = standardTypeOf(valueType);
  if (Array.isArray(choices) && choices.length > 0) return "choice";
  if (type === "boolean@1") return "switch";
  if (type === "number@1") return "number";
  if (type === colorType) return "color";
  return "text";
}

/** A value of the type `rgb-color@1`. */
export interface RgbColor {
  red: number;
  green: number;
  blue: number;
}

/** A colour of the type `rgb-color@1`, as a browser writes it, such as `#ff000a`. `undefined` when it is not one. */
export function colorText(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { red, green, blue } = value as Record<string, unknown>;
  const parts = [red, green, blue].map((part) => (typeof part === "number" ? Math.round(part).toString(16).padStart(2, "0") : undefined));
  return parts.includes(undefined) ? undefined : `#${parts.join("")}`;
}

/** The opposite: the value of a colour that is written as a browser writes it. */
export function colorValue(text: string): RgbColor {
  const part = (start: number) => Number.parseInt(text.slice(start, start + 2), 16);
  return { red: part(1), green: part(3), blue: part(5) };
}
