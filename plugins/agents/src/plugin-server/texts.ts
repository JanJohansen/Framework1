import { colorText, exactDurationText, momentText, standardTypeOf } from "@f1/sdk";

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

/** What a value can be, such as `number from 0 to 100 %`. */
export function typeForAgent(valueType: unknown): string {
  if (valueType === undefined) return "anything";
  const { type, unit, min, max, choices, items, fields } = standardTypeOf(valueType);
  if (Array.isArray(choices)) return `one of ${choices.map(({ value, name }: { value: unknown; name?: string }) => `${JSON.stringify(value)}${name === undefined ? "" : ` (${name})`}`).join(", ")}`;
  const name = type.replace(/@\d+$/, "");
  if (items !== undefined) return `list of ${typeForAgent(items)}`;
  if (fields !== undefined) return `{ ${Object.entries(fields as object).map(([field, inside]) => `${field}: ${typeForAgent(inside)}`).join(", ")} }`;
  if (min === undefined && max === undefined) return name;
  return [name, min !== undefined && `from ${min}`, max !== undefined && `to ${max}`, unit].filter(Boolean).join(" ");
}
