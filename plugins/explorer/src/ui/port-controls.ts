/**
 * The controls of the page for setting an input and running a call. An input has a control that fits its type; a call has a field
 * for each argument. Nothing is sent for a control that has not been used, and a value that does not fit its type holds back the
 * whole call, with the problem named by its field. The rules are plain functions, tested without the page.
 */
import { configRowOf, configRowsOf, problemWithValue, standardTypeOf, type ConfigDefinition, type ConfigRow, type InputState, type OutputState } from "@f1/sdk";
import type { PortGroup } from "./object-details.ts";

/** What a call takes: a row for each argument, and the names of those that can be left out. */
export interface CallControls {
  readonly rows: ConfigRow[];
  readonly optional: string[];
}

/** The control of an input. */
export interface InputRow extends ConfigRow {
  /** Only for a stream, which only a link or a program can send to: what is in it. */
  readonly streamText?: string;
  /** Whether the object has the input right now. If not, such as for a lamp without contact, it cannot be used. */
  readonly isPresent: boolean;
  /** What was asked for last, while the output with the same name says something else and has not changed since. */
  readonly asked?: unknown;
  readonly group?: PortGroup;
}

/** A call of the object, with its description and the fields of its arguments. */
export interface CallPanel {
  readonly name: string;
  /** What the page calls it: the name in its description, or one made from `name`. */
  readonly label: string;
  /** Whether the object has the call right now. If not, it cannot be run. */
  readonly isPresent: boolean;
  readonly description?: string;
  readonly group?: PortGroup;
  readonly controls: CallControls;
}

/** What a field of a description needs: its value type, and optionally its description, and whether it can be left out. */
interface FieldDescription {
  readonly valueType: ConfigDefinition["valueType"];
  readonly name?: string;
  readonly description?: string;
  readonly group?: PortGroup;
  readonly optional?: boolean;
}

/** One row for each input that the object describes, with the value to show in it. The order is the object's own, which puts what matters most first. */
export function inputControlsOf(
  inputs: Readonly<Record<string, FieldDescription>>,
  current: Readonly<Record<string, InputState>>,
  outputs: Readonly<Record<string, OutputState>> = {},
): InputRow[] {
  return Object.entries(inputs).map(([name, input]) => {
    const asked = askedFor(input, current[name], outputs[name]);
    return {
      ...configRowOf(name, asField(input), latestOf(input, current[name], outputs[name])),
      isPresent: Object.hasOwn(current, name),
      ...(asked !== undefined && { asked }),
      ...(input.group !== undefined && { group: input.group }),
    };
  });
}

/** What the object has not answered yet. Numbers that are nearly the same count as the same, since a lamp comes only as near as it can. */
function askedFor(input: FieldDescription, asked: InputState | undefined, actual: OutputState | undefined): unknown {
  if (asked?.value === undefined || actual?.value === undefined || latestOf(input, asked, actual) !== asked.value) return undefined;
  const [wanted, now] = [asked.value, actual.value];
  if (typeof wanted === "number" && typeof now === "number") {
    const { min = 0, max = 0 } = standardTypeOf(input.valueType) as { min?: number; max?: number };
    return Math.abs(wanted - now) <= Math.abs(max - min) / 100 ? undefined : wanted;
  }
  return JSON.stringify(wanted) === JSON.stringify(now) ? undefined : wanted;
}

/**
 * What the control of an input shows. The input holds what was last asked for, and the output with the same name how the
 * object is, so the later of the two is shown. The control then follows a lamp that is switched on the wall, and shows how the
 * lamp is when nobody has asked for anything. An output with values of another type has only the name in common.
 */
function latestOf({ valueType }: FieldDescription, asked: InputState | undefined, actual: OutputState | undefined): unknown {
  if (actual?.value === undefined || problemWithValue(valueType, actual.value) !== undefined) return asked?.value;
  if (asked?.value === undefined) return actual.value;
  return (actual.ts ?? 0) > (asked.ts ?? 0) ? actual.value : asked.value;
}

/** The fields of a call, from its arguments. A call without arguments has none. */
export function callControlsOf(definition: { readonly arguments?: Readonly<Record<string, FieldDescription>> }): CallControls {
  const named = definition.arguments ?? {};
  const rows = configRowsOf(Object.fromEntries(Object.entries(named).map(([name, argument]) => [name, asField(argument)])) as Record<string, ConfigDefinition>, undefined);
  const optional = Object.entries(named).filter(([, argument]) => argument.optional === true).map(([name]) => name);
  return { rows, optional };
}

/**
 * What a call is given, from the drafts of its fields. A required argument that was never used is a problem; an optional one that
 * was never used is left out. When any value does not fit, nothing is given.
 */
export function givenOf(
  rows: readonly ConfigRow[],
  drafts: Readonly<Record<string, unknown>>,
  optional: readonly string[],
): { given: Record<string, unknown>; problems: Record<string, string> } {
  const problems: Record<string, string> = {};
  const given: Record<string, unknown> = {};
  for (const row of rows) {
    if (!Object.hasOwn(drafts, row.name)) {
      if (!optional.includes(row.name)) problems[row.name] = "is required";
      continue;
    }
    const problem = problemWithValue(row.valueType, drafts[row.name]);
    if (problem) problems[row.name] = problem;
    else given[row.name] = drafts[row.name];
  }
  return Object.keys(problems).length > 0 ? { given: {}, problems } : { given, problems };
}

/** The part of a description that a field needs: its value type, its name and its description. */
function asField({ valueType, name, description }: FieldDescription): ConfigDefinition & { name?: string } {
  return { valueType, ...(name !== undefined && { name }), ...(description !== undefined && { description }) };
}
