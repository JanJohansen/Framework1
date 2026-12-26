import { momentText } from "./time-texts.ts";
import { colorText, standardTypeOf, type AnyValueType } from "./value-types.ts";

/** What a value is called where there is little room, such as on a node in a flow or on a dashboard: "true", "21.5 °C" or the name of a choice. */
export function valueText(value: unknown, valueType: unknown): string {
  if (value === undefined || value === null) return "";
  const { type, unit, choices } = valueType === undefined ? ({} as ReturnType<typeof standardTypeOf>) : standardTypeOf(valueType as AnyValueType);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number" && type === "date-time@1") return momentText(value, "minutes");
  if (typeof value === "number") return type === "duration@1" ? exactDurationText(value) : `${Math.round(value * 100) / 100}${typeof unit === "string" ? ` ${unit}` : ""}`;
  if (typeof value === "string") {
    const choice = Array.isArray(choices) ? choices.find((each: { value: unknown }) => each.value === value) : undefined;
    return (choice as { name?: string } | undefined)?.name ?? value;
  }
  return colorText(value) ?? JSON.stringify(value);
}

const units = [
  { milliseconds: 3_600_000, name: "h" },
  { milliseconds: 60_000, name: "min" },
  { milliseconds: 1000, name: "s" },
] as const;

/** All of a length of time, such as "1 h 30 min 5 s". `durationText` has only the two largest units. */
export function exactDurationText(milliseconds: number): string {
  let left = Math.round(milliseconds);
  const parts: string[] = [];
  for (const unit of units) {
    const count = Math.floor(left / unit.milliseconds);
    if (count > 0) parts.push(`${count} ${unit.name}`);
    left -= count * unit.milliseconds;
  }
  if (left > 0 || parts.length === 0) parts.push(`${left} ms`);
  return parts.join(" ");
}
