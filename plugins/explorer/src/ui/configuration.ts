/**
 * The configuration of an object, as the property editor shows it. Each field that the types and the object describe becomes a row
 * with the control that fits its value type. The checks of the type are made here before a value is sent, so that an obvious mistake
 * is shown at once. The rest is left to the owner, which decides whether a value is right. These are plain functions, tested without the page.
 */
import { problemWithValue, type ConfigDefinition } from "@f1/sdk";
import { choiceNamesOf, labelOf } from "./object-details.ts";

/** What a user types or clicks for a field: a box for yes or no, a number, a list of choices, a colour, or a text. */
export type ConfigControl = "checkbox" | "number" | "choice" | "color" | "text";

/** One field of the configuration, with what the editor needs to show and check it. */
export interface ConfigRow {
  readonly name: string;
  /** What the page calls it: the name in its description, or one made from `name`. */
  readonly label: string;
  readonly description?: string;
  readonly unit?: string;
  readonly control: ConfigControl;
  /** The value type as the type says it, which the checks use as they are. */
  readonly valueType: ConfigDefinition["valueType"];
  readonly min?: number | string;
  readonly max?: number | string;
  /** How far apart the numbers are that a control offers. */
  readonly step?: number;
  /** The values that a choice accepts, in the order the type gives them. */
  readonly choices: unknown[];
  /** What each of them is called, in the same order. */
  readonly choiceNames: string[];
  readonly defaultValue?: unknown;
  /** A secret text is never shown; only whether it is set. */
  readonly secret: boolean;
  /** Whether a value is set. For a secret text this is what the object says, `{ set: true }`. */
  readonly isSet: boolean;
  /** The value that is set, or `undefined` when nothing is. A secret text has none to show. */
  readonly value: unknown;
}

/**
 * The rows of the configuration, sorted by name. `configured` is what the object holds, with the defaults left out; a secret text is
 * there as `{ set: true }`, which is how the Core DB shows it to everybody but the owner.
 */
export function configRowsOf(fields: Readonly<Record<string, ConfigDefinition>>, configured: Readonly<Record<string, unknown>> | undefined): ConfigRow[] {
  return Object.entries(fields)
    .map(([name, field]) => rowOf(name, field, configured?.[name]))
    .sort((first, second) => (first.name < second.name ? -1 : first.name > second.name ? 1 : 0));
}

/** The row of one field, with the value that is given for it, or its default. */
export function rowOf(name: string, field: ConfigDefinition & { readonly name?: string }, given: unknown): ConfigRow {
  const options = typeof field.valueType === "string" ? {} : (field.valueType as Record<string, unknown>);
  const choices = Array.isArray(options.choices) ? options.choices.map((choice: { value: unknown }) => choice.value) : [];
  const names = choiceNamesOf(field.valueType);
  const secret = field.secret === true;
  const isSet = given !== undefined;
  return {
    name,
    label: field.name ?? labelOf(name),
    description: field.description,
    unit: typeof options.unit === "string" ? options.unit : undefined,
    control: controlOf(typeNameOf(field.valueType), choices.length > 0),
    valueType: field.valueType,
    min: typeof options.min === "number" || typeof options.min === "string" ? options.min : undefined,
    max: typeof options.max === "number" || typeof options.max === "string" ? options.max : undefined,
    step: typeof options.step === "number" ? options.step : undefined,
    choices,
    choiceNames: choices.map((choice: unknown) => names.get(choice) ?? String(choice)),
    defaultValue: field.default,
    secret,
    isSet,
    value: secret ? undefined : (given ?? field.default),
  };
}

/** The control that fits the value type: a choice when the type has choices, otherwise by the type of value. */
function controlOf(typeName: string | undefined, hasChoices: boolean): ConfigControl {
  if (hasChoices) return "choice";
  if (typeName === "boolean@1") return "checkbox";
  if (typeName === "number@1") return "number";
  if (typeName === "rgb-color@1") return "color";
  return "text";
}

/** The name of a value type, which is the name itself or the `type` of its options. */
function typeNameOf(valueType: ConfigDefinition["valueType"]): string | undefined {
  return typeof valueType === "string" ? valueType : (valueType as { type?: string }).type;
}

/**
 * What a row shows as its value: the value that is set or its default, and `set` or `not set` for a secret text, whose value is never shown.
 */
export function shownValueOf(row: ConfigRow): unknown {
  if (row.secret) return row.isSet ? "set" : "not set";
  return row.value;
}

/**
 * The value that a control gives for what was typed. A number is a number when the text is one; otherwise the text is kept, so that
 * the check of the type can refuse it with a clear reason.
 */
export function valueFromText(row: ConfigRow, text: string): unknown {
  if (row.control !== "number") return text;
  const number = Number(text);
  return text.trim() !== "" && Number.isFinite(number) ? number : text;
}

/** What is wrong with a value for a row, according to its type, or `undefined` when it fits. The owner still decides the rest. */
export function checkConfigValue(row: ConfigRow, value: unknown): string | undefined {
  return problemWithValue(row.valueType, value);
}

/**
 * What a save sends, from what the user has typed or chosen. A secret text that is left empty keeps its value, since it is never shown.
 * When any value does not fit its type, nothing is sent, and the problem is named by its field, so that the user can correct it.
 */
export function changesOf(
  rows: readonly ConfigRow[],
  drafts: Readonly<Record<string, unknown>>,
): { changes: Record<string, unknown>; problems: Record<string, string> } {
  const problems: Record<string, string> = {};
  const changes: Record<string, unknown> = {};
  for (const row of rows) {
    if (!Object.hasOwn(drafts, row.name)) continue;
    const value = drafts[row.name];
    if (row.secret && value === "") continue;
    const problem = checkConfigValue(row, value);
    if (problem) problems[row.name] = problem;
    else changes[row.name] = value;
  }
  return Object.keys(problems).length > 0 ? { changes: {}, problems } : { changes, problems };
}
