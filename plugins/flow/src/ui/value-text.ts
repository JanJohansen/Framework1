/** How the flow editor writes what a user can set: a length of time, and the default value of an input. */
const units = [
  { milliseconds: 3_600_000, name: "h" },
  { milliseconds: 60_000, name: "min" },
  { milliseconds: 1000, name: "s" },
] as const;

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
