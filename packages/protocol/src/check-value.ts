import { isReservedArgument } from "./definitions.ts";
import { isRecord, type PlainRecord } from "./patch.ts";

/** A value type as F1 has it, or as an author writes it, where a definition can stand in the place of its name. */
type GivenValueType = string | { readonly type: string } | { readonly name: string; readonly valueType: GivenValueType };

/** What a call accepts. The rest of its description makes no difference here. */
interface GivenCall {
  readonly arguments?: { readonly [name: string]: { readonly valueType: GivenValueType; readonly optional?: boolean } };
}

/** The options that limit a value. Which of them there can be follows from the type. */
interface Options extends Limits {
  readonly type: string;
  readonly maxLength?: number;
  readonly maxItems?: number;
  readonly choices?: readonly { readonly value: unknown }[];
  readonly items?: GivenValueType;
  readonly fields?: Readonly<Record<string, GivenValueType>>;
}

/** Limits of a type of value, which is a number or a text that sorts in the right order. */
interface Limits {
  readonly min?: number | string;
  readonly max?: number | string;
}

/**
 * Says what is wrong with a value that somebody has asked an input for, or has given a call: its form, its limits or its choices.
 * `undefined` if it fits. A value type that this program does not know accepts everything. The step of a
 * number is not checked, since it only says how a user moves between the values.
 */
export function problemWithValue(valueType: GivenValueType | undefined, value: unknown): string | undefined {
  if (valueType === undefined) return undefined;
  if (typeof valueType === "object" && "name" in valueType) return problemWithValue(valueType.valueType, value);
  // A name that is not one of the standard ones belongs to a plugin, and is passed over at the end.
  const options = (typeof valueType === "string" ? { type: valueType } : valueType) as Options;
  const isNot = (what: string) => `${shown(value)} is not ${what}`;
  switch (options.type) {
    case "boolean@1":
      return typeof value === "boolean" ? undefined : isNot("true or false");
    case "number@1":
      return typeof value === "number" ? problemWithLimits(options, value) : isNot("a number");
    case "date-time@1":
      return typeof value === "number" ? problemWithLimits(options, value) : isNot("a point in time in milliseconds");
    case "duration@1":
      return typeof value === "number" ? problemWithLimits(options, value) : isNot("a number of milliseconds");
    case "date@1":
      return isDate(value) ? problemWithLimits(options, value) : isNot("a date");
    case "time@1":
      return isTime(value) ? problemWithLimits(options, value, withSeconds) : isNot("a time");
    case "string@1":
      if (typeof value !== "string") return isNot("a text");
      return problemWithCount(value.length, options.maxLength, "characters");
    case "enum@1": {
      const choices = (options.choices ?? []).map((choice) => choice.value);
      return choices.includes(value) ? undefined : isNot(`one of the choices: ${choices.join(", ")}`);
    }
    case "list@1": {
      if (!Array.isArray(value)) return isNot("a list");
      const problems = value.map((item, index) => within(`item ${index + 1}`, problemWithValue(options.items, item)));
      return problemWithCount(value.length, options.maxItems, "items") ?? firstOf(problems);
    }
    case "record@1": {
      if (!isRecord(value)) return isNot("an object with fields");
      const problems = Object.entries(options.fields ?? {}).map(([name, field]) => {
        return Object.hasOwn(value, name) ? within(name, problemWithValue(field, value[name])) : `"${name}" is missing`;
      });
      return firstOf(problems);
    }
    default:
      return undefined;
  }
}

/** Says what is wrong with the arguments of a call, with the name of the argument first. `undefined` if they fit. */
export function problemWithArguments({ arguments: described = {} }: GivenCall, given: PlainRecord): string | undefined {
  const unknown = Object.keys(given).find((name) => !Object.hasOwn(described, name) && !isReservedArgument(name));
  if (unknown !== undefined) return `"${unknown}" is not an argument of this call`;
  const problems = Object.entries(described).map(([name, { valueType, optional }]) => {
    if (Object.hasOwn(given, name)) return within(name, problemWithValue(valueType, given[name]));
    return optional ? undefined : `"${name}" is missing`;
  });
  return firstOf(problems);
}

/** `comparable` turns a value into a form that can be compared, if it is not one already. */
function problemWithLimits<Value extends number | string>({ min, max }: Limits, value: Value, comparable = (limit: number | string) => limit) {
  if (min !== undefined && comparable(value) < comparable(min)) return `${shown(value)} is below the lowest value, ${min}`;
  if (max !== undefined && comparable(value) > comparable(max)) return `${shown(value)} is above the highest value, ${max}`;
  return undefined;
}

function problemWithCount(count: number, most: number | undefined, what: string): string | undefined {
  return most !== undefined && count > most ? `it has ${count} ${what}, and at most ${most} are allowed` : undefined;
}

function within(part: string, problem: string | undefined): string | undefined {
  return problem && `${part}: ${problem}`;
}

function firstOf(problems: (string | undefined)[]): string | undefined {
  return problems.find((problem) => problem !== undefined);
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // JavaScript moves a day that does not exist, such as 30 February, into the next month.
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function isTime(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);
}

/** `14:30` and `14:30:00` are the same time. */
function withSeconds(time: number | string): string {
  return String(time).length === 5 ? `${time}:00` : String(time);
}

/** Short enough for a text that a person reads. */
function shown(value: unknown): string {
  const text = JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 60)} …` : text;
}
