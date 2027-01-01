import { colorText, labelOf, ownValueText, standardTypeOf, valueTypeText, type Described, type LiveObject, type OutputState, type Subscription } from "@f1/sdk";

/** Which part of the object a line is from. */
export type PortRole = "output" | "input" | "call";

/** What a port is, besides what the object is for, which has a heading of its own. */
export type PortGroup = "setting" | "connection";

/** One output, input or call, as the page of the selected object shows it. */
export interface PortLine {
  /** The ID of the port, such as `light-reading_lamp-brightness`. */
  readonly name: string;
  /** What the page calls it: the name in its description, or one made from the ID. */
  readonly label: string;
  readonly role: PortRole;
  readonly description?: string;
  readonly group?: PortGroup;
  /** Whether the object has it right now. One that only its types describe is shown dimmed. An event is there when it is described. */
  readonly isPresent: boolean;
  /** What the object says it is, as text. Only for an output or an input, and only when there is a value. */
  readonly value?: string;
  /** What comes after the numbers. A value that a plugin has written, as `ownValueText` tells, already has all that belongs to it. */
  readonly unit?: string;
  /** Whether `value` is what a plugin has made of it. */
  readonly isWrittenByPlugin?: boolean;
  /** As it is described. The history decides from it whether it is a graph or a band. */
  readonly valueType?: unknown;
  /** The policy that its author suggests for recording it. */
  readonly recording?: boolean;
  /** Only for a choice: what its values are called, for those that have a name. `value` is that name already, and events need it. */
  readonly choices?: ReadonlyMap<unknown, string>;
  /** Only for a colour: how the page writes it, so that the colour itself can be shown beside its value. */
  readonly color?: string;
  /** Milliseconds since 1970 in UTC, when the value was measured or set. */
  readonly time?: number;
  /** Only for a stream, which has no value: what is in it, such as "audio as pcm-s16, 48 kHz, mono". */
  readonly streamText?: string;
  /** An event, or an on-demand value: it is sent only while somebody follows it, which the page does while the object is open. */
  readonly isFollowable: boolean;
  /** An event is not kept by F1, so the page lists what was followed instead of a value. */
  readonly isEvent: boolean;
}

/**
 * The lines of each part of the object. A name that begins with an underscore is a debug port, which is listed apart in `debug`
 * and is missing from the other lists.
 */
export interface Ports {
  readonly outputs: PortLine[];
  readonly inputs: PortLine[];
  readonly calls: PortLine[];
  readonly debug: PortLine[];
}

/** What the page needs of an object. It is what the subscription to the whole object gives. */
type Live = Partial<Pick<LiveObject, "outputs" | "inputs" | "calls">>;

/** How long a value can be before the page shortens it. */
const shownLength = 120;
/** How many lines of a list are shown at first. */
const shownLines = 8;

/** How many events of a followed event are kept, the latest first. */
export const latestEventCount = 100;

/** One event that the page has followed, with when it happened. */
export interface FollowedEvent {
  readonly data: unknown;
  /** Milliseconds since 1970 in UTC. */
  readonly ts: number;
}

/**
 * What the page keeps while it follows an event or an on-demand value. `events` are the latest
 * events of an event. `lost` counts the events that were missing, because they came faster than they could be read.
 */
export interface FollowedPort {
  readonly subscription: Subscription<OutputState>;
  /** The latest of an on-demand value, with when it was measured. */
  state: OutputState | undefined;
  readonly events: FollowedEvent[];
  lost: number;
}

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The outputs, inputs and calls, each once and in the order that they are described in. What is described but not there is listed too, and so is what
 * the object has without any description. A value comes from the object, and its unit from the value type that is described.
 */
export function portsOf(described: Described | undefined, object: Live | undefined): Ports {
  const outputs = linesOf("output", described?.outputs, object?.outputs ?? {});
  const inputs = inOrderOf(outputs, linesOf("input", described?.inputs, object?.inputs ?? {}));
  const calls = linesOf("call", described?.calls, object?.calls ?? {});
  const debug = [...outputs, ...inputs, ...calls].filter(({ name }) => isDebugName(name));
  return {
    outputs: outputs.filter(({ name }) => !isDebugName(name)),
    inputs: inputs.filter(({ name }) => !isDebugName(name)),
    calls: calls.filter(({ name }) => !isDebugName(name)),
    debug,
  };
}

/**
 * Inputs in the same order as the outputs with the same names, so that a setting is found in the same place on both sides. The types and the
 * object can describe the two in different orders. An input without such an output keeps its place.
 */
function inOrderOf(outputs: readonly PortLine[], inputs: readonly PortLine[]): PortLine[] {
  const places = new Map(outputs.map(({ name }, place) => [name, place]));
  const paired = inputs.filter(({ name }) => places.has(name)).sort((first, second) => places.get(first.name)! - places.get(second.name)!);
  return inputs.map((input) => (places.has(input.name) ? paired.shift()! : input));
}

/**
 * The outputs of the two cards: the values, and the events. Both keep the order that the object gives, which puts what matters most first. The
 * `error` output is the last one, since what it says is at the top of the object too.
 */
export function outputsByPortType(outputs: readonly PortLine[]): { values: PortLine[]; events: PortLine[] } {
  const shown = [...presentFirst(outputs.filter(({ name }) => name !== "error")), ...outputs.filter(({ name }) => name === "error")];
  return { values: shown.filter(({ isEvent }) => !isEvent), events: shown.filter(({ isEvent }) => isEvent) };
}

/** Moves what the object does not have right now to the end, and otherwise keeps the order. */
export function presentFirst<Port extends { readonly isPresent: boolean }>(ports: readonly Port[]): Port[] {
  return [...ports.filter(({ isPresent }) => isPresent), ...ports.filter(({ isPresent }) => !isPresent)];
}

/** A debug port has a name that begins with an underscore, such as `_traffic`. Those are kept out of the way of the normal ports. */
export function isDebugName(name: string): boolean {
  return name.startsWith("_");
}

/** The text of a value, with one line for each item of a list and for each field of a record. What has more inside it is written as JSON. */
export function textOf(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value.join("\n");
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const fields = value === null || Array.isArray(value) ? undefined : Object.entries(value);
  if (fields?.every(([, field]) => ["string", "number", "boolean"].includes(typeof field))) return fields.map(([name, field]) => `${labelOf(name)}: ${field}`).join("\n");
  return JSON.stringify(value);
}

/** What the values of a choice are called, such as "Pressed twice" for `multi_press_2`, for those that have a name. */
export function choiceNamesOf(valueType: unknown): ReadonlyMap<unknown, string> {
  const { choices } = standardTypeOf(valueType);
  if (!Array.isArray(choices)) return new Map();
  return new Map(choices.flatMap(({ value, name }: { value: unknown; name?: unknown }) => (typeof name === "string" ? [[value, name]] : [])));
}

/** The part of a text that is shown at first, and whether there is more to open. A list is cut off between its lines, and not inside one. */
export function shortened(text: string, length = shownLength): { short: string; isLong: boolean } {
  const lines = text.split("\n");
  if (length === shownLength && lines.length > 1 && lines.every((line) => line.length <= length)) {
    return lines.length > shownLines ? { short: `${lines.slice(0, shownLines).join("\n")}\n…`, isLong: true } : { short: text, isLong: false };
  }
  return text.length > length ? { short: `${text.slice(0, length)}…`, isLong: true } : { short: text, isLong: false };
}

/** What the user is told when F1 or an owner has refused something. */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The errors that the object reports, from its output `error`. */
export function errorsOf(object: Live): string[] {
  const errors = object.outputs?.error?.value;
  return Array.isArray(errors) ? errors.filter((error): error is string => typeof error === "string") : [];
}

/**
 * What the errors say about one part of the object, which is the name of an input, or `Configuration`. The SDK of the owner begins its texts with it
 * when a value has been refused.
 */
export function errorsAbout(errors: readonly string[], part: string): string[] {
  const start = `${part}: `;
  return errors.filter((error) => error.startsWith(start)).map((error) => error.slice(start.length));
}

interface DescribedPort {
  readonly name?: string;
  readonly description?: string;
  readonly group?: PortGroup;
  readonly valueType?: unknown;
  readonly portType?: string;
  readonly recording?: boolean;
}

/** What an object says of one of its ports. An event is never kept, so it has no value, and an on-demand value has no value until it is followed. */
interface PresentPort {
  readonly value?: unknown;
  readonly ts?: number;
  readonly onDemand?: boolean;
}

function linesOf(role: PortRole, described: Record<string, DescribedPort> | undefined, present: Record<string, PresentPort>): PortLine[] {
  // The declared ports come in the order the object declares them, since that is how it says what matters most. The others follow by name.
  const declared = Object.keys(described ?? {});
  const undeclared = Object.keys(present).filter((name) => !declared.includes(name)).sort(compare);
  const names = [...new Set([...declared, ...undeclared])];
  return names.map((name): PortLine => {
    const definition = described?.[name];
    const state = present[name];
    const isEvent = role === "output" && definition?.portType === "event";
    const isStream = definition?.portType === "stream";
    const color = standardTypeOf(definition?.valueType).type === "rgb-color@1" ? colorText(state?.value) : undefined;
    const own = ownValueText(state?.value, definition?.valueType);
    const choices = choiceNamesOf(definition?.valueType);
    return {
      name,
      label: definition?.name ?? labelOf(name),
      role,
      description: definition?.description,
      ...(definition?.group !== undefined && { group: definition.group }),
      isPresent: state !== undefined || isEvent || isStream,
      ...(isStream && { streamText: valueTypeText(definition.valueType) }),
      value: own ?? color ?? choices.get(state?.value) ?? (state?.value === undefined ? undefined : textOf(state.value)),
      ...(color && { color }),
      ...(choices.size > 0 && { choices }),
      unit: unitOf(definition?.valueType),
      ...(own !== undefined && { isWrittenByPlugin: true }),
      ...(definition?.valueType !== undefined && { valueType: definition.valueType }),
      ...(definition?.recording !== undefined && { recording: definition.recording }),
      time: state?.ts,
      isEvent,
      isFollowable: role === "output" && (isEvent || state?.onDemand === true),
    };
  });
}

/** A unit is an option of the value type, such as `%` for `{ type: "number@1", unit: "%" }`. */
function unitOf(valueType: unknown): string | undefined {
  const { unit } = standardTypeOf(valueType);
  return typeof unit === "string" ? unit : undefined;
}
