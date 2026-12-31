import { ownValueText } from "./known-value-types.ts";
import { momentText } from "./time-texts.ts";
import { colorText, standardTypeOf, type AnyValueType } from "./value-types.ts";

/** What a value is called where there is little room, such as on a node in a flow or on a dashboard: "true", "21.5 °C", the name of a choice, or what the plugin of the value type makes of it. */
export function valueText(value: unknown, valueType: unknown): string {
  if (value === undefined || value === null) return "";
  const own = ownValueText(value, valueType);
  if (own !== undefined) return own;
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

/** What a value can be, for whoever has to write one, such as `number from 0 to 100 %`. A choice is given by its value, with its name after it. */
export function valueTypeText(valueType: unknown): string {
  if (valueType === undefined) return "anything";
  const { type, unit, min, max, choices, items, fields, formats } = standardTypeOf(valueType);
  if (Array.isArray(choices)) return `one of ${choices.map(({ value, name }: { value: unknown; name?: string }) => `${JSON.stringify(value)}${name === undefined ? "" : ` (${name})`}`).join(", ")}`;
  const name = type.replace(/@\d+$/, "");
  if (items !== undefined) return `list of ${valueTypeText(items)}`;
  if (fields !== undefined) return `{ ${Object.entries(fields as object).map(([field, inside]) => `${field}: ${valueTypeText(inside)}`).join(", ")} }`;
  if (Array.isArray(formats) && formats.length > 0) return `${name} as ${formats.map((format: object) => Object.entries(format).map(([property, value]) => formatPartText(property, value)).filter(Boolean).join(", ")).join(" or ")}`;
  return [name, min !== undefined && `from ${min}`, max !== undefined && `to ${max}`, unit].filter(Boolean).join(" ");
}

const videoNames: Readonly<Record<string, string>> = { mjpeg: "pictures (mjpeg)", fmp4: "MP4 (fmp4)" };

/** One property of the format of a stream. One that nobody here knows is written with its name. */
function formatPartText(property: string, value: unknown): string {
  if (property === "sampleRate" && typeof value === "number") return `${value / 1000} kHz`;
  if (property === "channels") return value === 1 ? "mono" : value === 2 ? "stereo" : `${value} channels`;
  if (property === "height") return `${value} lines`;
  if (property === "complete") return value === true ? "without losing anything" : "";
  if (property === "video") return videoNames[String(value)] ?? String(value);
  return property === "audio" || property === "video" || property === "format" ? String(value) : `${property} ${typeof value === "object" ? JSON.stringify(value) : String(value)}`;
}
