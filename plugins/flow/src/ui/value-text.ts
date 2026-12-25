import { colorText, standardTypeOf, type AnyValueType } from "@f1/sdk";

/** What a value is called beside its port, where there is little room: "true", "21.5 °C" or the name of a choice. */
export function valueText(value: unknown, valueType: unknown): string {
  if (value === undefined || value === null) return "";
  const { type, unit, choices } = valueType === undefined ? ({} as ReturnType<typeof standardTypeOf>) : standardTypeOf(valueType as AnyValueType);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number" && type === "date-time@1") return moment.format(value);
  if (typeof value === "number") return type === "duration@1" ? durationText(value) : `${Math.round(value * 100) / 100}${typeof unit === "string" ? ` ${unit}` : ""}`;
  if (typeof value === "string") {
    const choice = Array.isArray(choices) ? choices.find((each: { value: unknown }) => each.value === value) : undefined;
    return (choice as { name?: string } | undefined)?.name ?? value;
  }
  return colorText(value) ?? JSON.stringify(value);
}

const moment = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const units = [
  { milliseconds: 3_600_000, name: "h" },
  { milliseconds: 60_000, name: "min" },
  { milliseconds: 1000, name: "s" },
] as const;

/** Such as "1 h 30 min". */
export function durationText(milliseconds: number): string {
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

/** How a duration is best shown in a box with a unit: the largest unit that gives a whole number. */
export function splitDuration(milliseconds: number): { count: number; unit: number } {
  const unit = milliseconds === 0 ? 1000 : (units.find((each) => milliseconds % each.milliseconds === 0)?.milliseconds ?? 1);
  return { count: milliseconds / unit, unit };
}

export const durationUnits = [
  { value: 1, name: "milliseconds" },
  { value: 1000, name: "seconds" },
  { value: 60_000, name: "minutes" },
  { value: 3_600_000, name: "hours" },
] as const;

/** How a default value is written in its field: a number or a text as it is, and anything else as JSON. */
export function defaultValueText(type: string, value: unknown): string {
  if (value === undefined) return "";
  return type === "number@1" || type === "string@1" ? String(value) : JSON.stringify(value);
}

/** The opposite: what the user has written for a value of this type. An empty field means no value. */
export function defaultValueFrom(type: string, text: string): { value: unknown } | { problem: string } {
  if (text.trim() === "") return { value: undefined };
  if (type === "string@1") return { value: text };
  if (type === "number@1") return { value: Number(text) };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { problem: 'This is not JSON. Write for example 5, "text" or { "name": "value" }' };
  }
}
