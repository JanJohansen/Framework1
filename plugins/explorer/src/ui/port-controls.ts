/**
 * The controls of the panel for setting an input and running a call. An input has a control that fits its type; a call has a field
 * for each argument. Nothing is sent for a control that has not been used, and a value that does not fit its type holds back the
 * whole call, with the problem named by its field. The rules are plain functions, tested without the page.
 */
import type { ConfigDefinition, InputState } from "@f1/sdk";
import { checkConfigValue, configRowsOf, type ConfigRow } from "./configuration.ts";

/** What a call takes: a row for each argument, and the names of those that can be left out. */
export interface CallControls {
  readonly rows: ConfigRow[];
  readonly optional: string[];
}

/** A call of the object, with its description and the fields of its arguments. */
export interface CallPanel {
  readonly name: string;
  readonly description?: string;
  readonly controls: CallControls;
}

/** What a field of a description needs: its value type, and optionally its description, and whether it can be left out. */
interface FieldDescription {
  readonly valueType: ConfigDefinition["valueType"];
  readonly description?: string;
  readonly optional?: boolean;
}

/** One row for each input that the object describes, with the value that it has now. */
export function inputControlsOf(inputs: Readonly<Record<string, FieldDescription>>, current: Readonly<Record<string, Pick<InputState, "value">>>): ConfigRow[] {
  const fields = Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name, asField(input)])) as Record<string, ConfigDefinition>;
  const values = Object.fromEntries(Object.entries(current).map(([name, state]) => [name, state.value]));
  return configRowsOf(fields, values);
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
    const problem = checkConfigValue(row, drafts[row.name]);
    if (problem) problems[row.name] = problem;
    else given[row.name] = drafts[row.name];
  }
  return Object.keys(problems).length > 0 ? { given: {}, problems } : { given, problems };
}

/** The part of a description that a field needs: its value type and its description. */
function asField({ valueType, description }: FieldDescription): ConfigDefinition {
  return description === undefined ? { valueType } : { valueType, description };
}
