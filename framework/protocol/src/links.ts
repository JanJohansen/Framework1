import { levelOfCall } from "./access.ts";
import { callIn, outputIn, parseAddress } from "./address.ts";
import { isReservedArgument, type CallDefinition, type InputDefinition } from "./definitions.ts";
import { F1Error } from "./errors.ts";
import { isRecord, type PlainRecord } from "./patch.ts";
import { chooseFormat, type StreamFormat } from "./streams.ts";

/** The type of an object that is a link. F1 itself gives it a meaning: it carries the data. */
export const linkType = "link@1";

/** The two ends of a link: an output, and an input or a call. */
export interface LinkEnds {
  from: { id: string; output: string };
  to: { id: string; part: "inputs" | "calls"; name: string };
}

/** Reads the two addresses of a link, and refuses those that nothing can be linked to or from. */
export function readLinkEnds(from: unknown, to: unknown): LinkEnds {
  if (typeof from !== "string" || typeof to !== "string") throw new F1Error("invalid", 'A link must have "from" and "to", which are addresses');
  const source = parseAddress(from);
  const target = parseAddress(to);
  const output = source.path.length === 2 ? outputIn(source.path) : undefined;
  if (output === undefined) throw new F1Error("invalid", `A link must begin at an output, such as "hue/switch-1:outputs.on", and not at "${from}"`);
  const input = target.path.length === 2 && target.path[0] === "inputs" ? target.path[1] : undefined;
  const name = input ?? callIn(target.path);
  if (name === undefined) throw new F1Error("invalid", `A link must end at an input or a call, such as "hue/lamp-3:inputs.on", and not at "${to}"`);
  return { from: { id: source.id, output }, to: { id: target.id, part: input === undefined ? "calls" : "inputs", name } };
}

/** What a link needs to know about an output. A value type can be a name, or a definition in its place. */
export interface LinkableOutput {
  readonly portType: "state" | "event" | "stream";
  readonly valueType?: unknown;
}

/** An input or a call, as it is described. */
export type LinkableTarget = Pick<InputDefinition, "portType" | "valueType" | "severalSenders"> | Pick<CallDefinition, "arguments" | "accessLevel" | "forAdministrators">;

/** Gives what a value type of a plugin is based on, or `undefined` for a name that is not known. */
export type FindValueType = (name: string) => unknown;

/**
 * Why the output cannot be linked to the input or the call, in words for a user, or `undefined` when it can. Nothing is converted on the way, so the
 * value types must match. The hub and the flow editor use the same rule. Without `findValueType`, a value type of a plugin matches only itself.
 */
export function whyNotLinked(output: LinkableOutput, target: LinkableTarget, findValueType: FindValueType = () => undefined): string | undefined {
  const mismatch = (from: unknown, to: unknown) => whyNotMatching(baseOf(from, findValueType), baseOf(to, findValueType), findValueType);
  const takesStream = "portType" in target && target.portType === "stream";
  if (output.portType === "stream") {
    if (!takesStream) return "A stream can only go to an input that takes a stream";
    return mismatch(output.valueType, target.valueType) ?? (formatOfLink(output, target, findValueType) ? undefined : "They have no format in common");
  }
  if (takesStream) return "The input takes a stream";
  if ("portType" in target) {
    if (output.portType === "event" && output.valueType === undefined) return "The event carries no value that the input could get";
    return mismatch(output.valueType, target.valueType);
  }
  if (output.portType === "state") return "A state cannot start a call. Only an event can";
  if (levelOfCall(target) === "administer") return "The call needs the access level Administer, and a link cannot make it";
  const required = requiredArguments(target);
  if (required.length === 0) return undefined;
  if (output.valueType === undefined) return `The call needs ${listed(required)}, and the event carries no value`;
  const carried = baseOf(output.valueType, findValueType);
  const fields = carried.type === "record@1" && isRecord(carried.fields) ? carried.fields : undefined;
  if (fields && required.every((name) => Object.hasOwn(fields, name))) {
    return required.map((name) => mismatch(fields[name], target.arguments![name]!.valueType)).find((reason) => reason !== undefined);
  }
  if (required.length > 1) return `The call needs ${listed(required)}, and the event does not carry all of them`;
  return mismatch(output.valueType, target.arguments![required[0]!]!.valueType);
}

/** The format of a stream across a link: the first that the input takes and the output offers. `undefined` if there is none. */
export function formatOfLink(output: LinkableOutput, input: Pick<InputDefinition, "valueType">, findValueType: FindValueType = () => undefined): StreamFormat | undefined {
  return chooseFormat(formatsOf(input.valueType, findValueType), formatsOf(output.valueType, findValueType));
}

/** The formats that a port offers or takes. `undefined` for one that does not say. */
export function formatsOf(valueType: unknown, findValueType: FindValueType = () => undefined): readonly StreamFormat[] | undefined {
  const { formats } = baseOf(valueType, findValueType);
  return Array.isArray(formats) ? formats.filter(isRecord) : undefined;
}

/** The arguments of the call that an event makes, when `whyNotLinked` has nothing against it. */
export function argumentsFrom(data: unknown, call: Pick<CallDefinition, "arguments">): PlainRecord {
  const required = requiredArguments(call);
  if (required.length === 0) return {};
  if (isRecord(data) && required.every((name) => Object.hasOwn(data, name))) {
    return Object.fromEntries(Object.entries(data).filter(([name]) => Object.hasOwn(call.arguments!, name) && !isReservedArgument(name)));
  }
  return { [required[0]!]: data };
}

function requiredArguments({ arguments: described = {} }: Pick<CallDefinition, "arguments">): string[] {
  return Object.keys(described).filter((name) => !described[name]!.optional);
}

/** A standard value type with its options. */
interface Base {
  readonly type: string;
  readonly [option: string]: unknown;
}

function baseOf(valueType: unknown, find: FindValueType): Base {
  if (typeof valueType === "string") {
    const known = find(valueType);
    return known === undefined ? { type: valueType } : baseOf(known, find);
  }
  if (!isRecord(valueType)) return { type: "json@1" };
  if (valueType.valueType !== undefined) return baseOf(valueType.valueType, find);
  return valueType as Base;
}

/** What people call the standard value types. */
const names: Record<string, string> = {
  "boolean@1": "a boolean",
  "number@1": "a number",
  "string@1": "a text",
  "enum@1": "a choice",
  "date@1": "a date",
  "time@1": "a time of day",
  "date-time@1": "a date and time",
  "duration@1": "a duration",
  "list@1": "a list",
  "record@1": "a record",
  "json@1": "plain data",
  "audio@1": "sound",
  "video@1": "video",
  "bytes@1": "bytes",
};

const nameOf = ({ type }: Base) => names[type] ?? `"${type}"`;

function whyNotMatching(from: Base, to: Base, find: FindValueType): string | undefined {
  const matching = (first: unknown, second: unknown) => whyNotMatching(baseOf(first, find), baseOf(second, find), find) === undefined;
  if (from.type === "enum@1") {
    const values = choicesOf(from);
    if (to.type === "string@1" && values.every((value) => typeof value === "string")) return undefined;
    if (to.type === "enum@1") {
      const missing = values.filter((value) => !choicesOf(to).includes(value));
      return missing.length === 0 ? undefined : `The choice ${listed(missing.slice(0, 3).map(String))} does not exist there`;
    }
  }
  // It takes anything that can be written as JSON, as it is. What comes out of such a port is not known, so it does not fit anything else.
  if (to.type === "json@1" && !["audio@1", "video@1", "bytes@1"].includes(from.type)) return undefined;
  if (from.type !== to.type) return `One is ${nameOf(from)}, and the other is ${nameOf(to)}`;
  if (from.type === "number@1" && from.unit !== undefined && to.unit !== undefined && from.unit !== to.unit) return `One is in ${from.unit}, and the other is in ${to.unit}`;
  if (from.type === "list@1" && !matching(from.items, to.items)) return "The lists contain different things";
  if (from.type === "record@1") {
    const [fields, wanted] = [from.fields, to.fields].map((each) => (isRecord(each) ? each : {})) as [PlainRecord, PlainRecord];
    const differs = Object.keys(wanted).some((name) => !Object.hasOwn(fields, name) || !matching(fields[name], wanted[name]));
    if (differs) return "The records have different fields";
  }
  return undefined;
}

function choicesOf({ choices }: Base): unknown[] {
  return Array.isArray(choices) ? choices.map((choice) => (isRecord(choice) ? choice.value : undefined)) : [];
}

function listed(texts: readonly string[]): string {
  const quoted = texts.map((text) => `"${text}"`);
  return quoted.length > 1 ? `${quoted.slice(0, -1).join(", ")} and ${quoted.at(-1)}` : quoted[0]!;
}
