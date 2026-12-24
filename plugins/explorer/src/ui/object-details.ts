import { colorText, type Described, type LiveObject, type OutputState, type Subscription } from "@f1/sdk";

/** Which part of the object a line is from. */
export type PortType = "output" | "input" | "call";

/** One output, input or call, as the page of the selected object shows it. */
export interface PortLine {
  /** The ID of the port, such as `light-reading_lamp-brightness`. */
  readonly name: string;
  /** What the page calls it: the name in its description, or one made from the ID. */
  readonly label: string;
  readonly type: PortType;
  readonly description?: string;
  /** Whether the object has it right now. One that only its types describe is shown dimmed. An event is there when it is described. */
  readonly isPresent: boolean;
  /** What the object says it is, as text. Only for an output or an input, and only when there is a value. */
  readonly value?: string;
  readonly unit?: string;
  /** As it is described. The history decides from it whether it is a graph or a band. */
  readonly valueType?: unknown;
  /** The policy that its author suggests for recording it. */
  readonly recording?: string;
  /** Only for a choice: what its values are called, for those that have a name. `value` is that name already, and events need it. */
  readonly choices?: ReadonlyMap<unknown, string>;
  /** Only for a colour: how the page writes it, so that the colour itself can be shown beside its value. */
  readonly color?: string;
  /** Milliseconds since 1970 in UTC, when the value was measured or set. */
  readonly time?: number;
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

/** How many events of a followed event are kept, the latest first. */
export const latestEventCount = 100;

/** One event that the page has followed, with when it happened and who sent it. */
export interface FollowedEvent {
  readonly data: unknown;
  /** Milliseconds since 1970 in UTC. */
  readonly ts: number;
  readonly from: string;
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
 * The outputs, inputs and calls, each once and sorted by name. What is described but not there is listed too, and so is what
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
 * `error` output is in neither, since the errors are shown at the top of the object.
 */
export function outputsByPortType(outputs: readonly PortLine[]): { values: PortLine[]; events: PortLine[] } {
  const shown = presentFirst(outputs.filter(({ name }) => name !== "error"));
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

/** The text of a value, with a list written one item on each line, and a record written as JSON. */
export function textOf(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) return value.join("\n");
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

/** What the values of a choice are called, such as "Pressed twice" for `multi_press_2`, for those that have a name. */
export function choiceNamesOf(valueType: unknown): ReadonlyMap<unknown, string> {
  const { choices } = (typeof valueType === "object" && valueType !== null ? valueType : {}) as { choices?: unknown };
  if (!Array.isArray(choices)) return new Map();
  return new Map(choices.flatMap(({ value, name }: { value: unknown; name?: unknown }) => (typeof name === "string" ? [[value, name]] : [])));
}

/**
 * The name that the page makes for a port whose description has none: the last part of its ID, in words, such as
 * "Brightness" for `light-reading_lamp-brightness`.
 */
export function labelOf(name: string): string {
  const part = name.slice(name.lastIndexOf("-") + 1);
  const words = part.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The part of a text that is shown at first, and whether there is more to open. */
export function shortened(text: string, length = shownLength): { short: string; isLong: boolean } {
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
  readonly valueType?: unknown;
  readonly portType?: string;
  readonly recording?: string;
}

/** What an object says of one of its ports. An event is never kept, so it has no value, and an on-demand value has no value until it is followed. */
interface PresentPort {
  readonly value?: unknown;
  readonly ts?: number;
  readonly onDemand?: boolean;
}

function linesOf(type: PortType, described: Record<string, DescribedPort> | undefined, present: Record<string, PresentPort>): PortLine[] {
  // The declared ports come in the order the object declares them, since that is how it says what matters most. The others follow by name.
  const declared = Object.keys(described ?? {});
  const undeclared = Object.keys(present).filter((name) => !declared.includes(name)).sort(compare);
  const names = [...new Set([...declared, ...undeclared])];
  return names.map((name): PortLine => {
    const definition = described?.[name];
    const state = present[name];
    const isEvent = type === "output" && definition?.portType === "event";
    const color = definition?.valueType === "rgb-color@1" ? colorText(state?.value) : undefined;
    const choices = choiceNamesOf(definition?.valueType);
    return {
      name,
      label: definition?.name ?? labelOf(name),
      type,
      description: definition?.description,
      isPresent: state !== undefined || isEvent,
      value: color ?? choices.get(state?.value) ?? (state?.value === undefined ? undefined : textOf(state.value)),
      ...(color && { color }),
      ...(choices.size > 0 && { choices }),
      unit: unitOf(definition?.valueType),
      ...(definition?.valueType !== undefined && { valueType: definition.valueType }),
      ...(definition?.recording !== undefined && { recording: definition.recording }),
      time: state?.ts,
      isEvent,
      isFollowable: type === "output" && (isEvent || state?.onDemand === true),
    };
  });
}

/** A unit is an option of the value type, such as `%` for `{ type: "number@1", unit: "%" }`. */
function unitOf(valueType: unknown): string | undefined {
  if (typeof valueType !== "object" || valueType === null) return undefined;
  const { unit } = valueType as { unit?: unknown };
  return typeof unit === "string" ? unit : undefined;
}
