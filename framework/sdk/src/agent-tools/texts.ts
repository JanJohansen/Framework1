import { colorText, exactDurationText, momentText, standardTypeOf } from "../index.ts";

/** A longer value is cut, such as a drawing or a script. */
const longestValue = 400;

/** A value as an agent has to write it itself, such as the value of a choice and not its name, together with its unit. */
export function valueForAgent(value: unknown, valueType: unknown): string {
  const { type, unit } = valueType === undefined ? { type: undefined, unit: undefined } : standardTypeOf(valueType);
  if (typeof value === "number") {
    if (type === "date-time@1") return momentText(value);
    if (type === "duration@1") return exactDurationText(value);
    return `${Math.round(value * 1000) / 1000}${unit === undefined ? "" : ` ${unit}`}`;
  }
  const text = colorText(value) ?? JSON.stringify(value) ?? "nothing";
  return text.length > longestValue ? `${text.slice(0, longestValue)} … (cut, it has ${text.length} characters)` : text;
}
