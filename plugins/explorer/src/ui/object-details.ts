import type { Described, LiveObject } from "@f1/sdk";

/** One output, input or call, as the panel of the selected object shows it. */
export interface PortLine {
  readonly name: string;
  readonly description?: string;
  /** Whether the object has it right now. One that only its types describe is shown dimmed. */
  readonly isPresent: boolean;
  /** What the object says it is, as text. Only for an output or an input, and only when there is a value. */
  readonly value?: string;
  readonly unit?: string;
  /** Milliseconds since 1970 in UTC, when the value was measured or set. */
  readonly time?: number;
}

/** The lines of each part of the panel. */
export interface Ports {
  readonly outputs: PortLine[];
  readonly inputs: PortLine[];
  readonly calls: PortLine[];
}

/** What the panel needs of an object. It is what the subscription to the whole object gives. */
type Live = Partial<Pick<LiveObject, "outputs" | "inputs" | "calls">>;

/** How long a value can be before the panel shortens it. */
const shownLength = 120;

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The outputs, inputs and calls, each once and sorted by name. What is described but not there is listed too, and so is what
 * the object has without any description. A value comes from the object, and its unit from the value type that is described.
 */
export function portsOf(described: Described | undefined, object: Live | undefined): Ports {
  return {
    outputs: linesOf(described?.outputs, object?.outputs ?? {}),
    inputs: linesOf(described?.inputs, object?.inputs ?? {}),
    calls: linesOf(described?.calls, object?.calls ?? {}),
  };
}

/** The text of a value, with a list written one item on each line, and a record written as JSON. */
export function textOf(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value.join("\n");
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

/** The part of a text that is shown at first, and whether there is more to open. */
export function shortened(text: string, length = shownLength): { short: string; isLong: boolean } {
  return text.length > length ? { short: `${text.slice(0, length)}…`, isLong: true } : { short: text, isLong: false };
}

/** The errors that the object reports, from its output `error`. */
export function errorsOf(object: Live): string[] {
  const errors = object.outputs?.error?.value;
  return Array.isArray(errors) ? errors.filter((error): error is string => typeof error === "string") : [];
}

interface DescribedPort {
  readonly description?: string;
  readonly valueType?: unknown;
}

function linesOf(described: Record<string, DescribedPort> | undefined, present: Record<string, { value?: unknown; ts?: number }>): PortLine[] {
  const names = [...new Set([...Object.keys(described ?? {}), ...Object.keys(present)])].sort(compare);
  return names.map((name): PortLine => {
    const definition = described?.[name];
    const state = present[name];
    return {
      name,
      description: definition?.description,
      isPresent: state !== undefined,
      value: state?.value === undefined ? undefined : textOf(state.value),
      unit: unitOf(definition?.valueType),
      time: state?.ts,
    };
  });
}

/** A unit is an option of the value type, such as `%` for `{ type: "number@1", unit: "%" }`. */
function unitOf(valueType: unknown): string | undefined {
  if (typeof valueType !== "object" || valueType === null) return undefined;
  const { unit } = valueType as { unit?: unknown };
  return typeof unit === "string" ? unit : undefined;
}
