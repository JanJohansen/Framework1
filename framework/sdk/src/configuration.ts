/**
 * The configuration of an object, as a page shows it. Each field that the types and the object describe becomes a row with the control that fits its
 * value type, and so can an input or an argument, which are described in the same way. The checks of the type are made here before a value is sent, so
 * that an obvious mistake is shown at once. The rest is left to the owner, which decides whether a value is right.
 */
import { problemWithValue, type ConfigDefinition } from "@f1/protocol";
import { controlFor, standardTypeOf, type ControlType } from "./value-types.ts";

/** One field of the configuration, with what an editor needs to show and check it. */
export interface ConfigRow {
  readonly name: string;
  /** What the page calls it: the name in its description, or one made from `name`. */
  readonly label: string;
  readonly description?: string;
  readonly unit?: string;
  readonly control: ControlType;
  /** The value type as the type says it, which the checks use as they are. */
  readonly valueType: ConfigDefinition["valueType"];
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
    .map(([name, field]) => configRowOf(name, field, configured?.[name]))
    .sort((first, second) => (first.name < second.name ? -1 : first.name > second.name ? 1 : 0));
}

/** The row of one field, with the value that is given for it, or its default. */
export function configRowOf(name: string, field: ConfigDefinition, given: unknown): ConfigRow {
  const { unit } = standardTypeOf(field.valueType);
  const secret = field.secret === true;
  const isSet = given !== undefined;
  return {
    name,
    label: field.name ?? labelOf(name),
    description: field.description,
    unit: typeof unit === "string" ? unit : undefined,
    control: controlFor(field.valueType),
    valueType: field.valueType,
    secret,
    isSet,
    value: secret ? undefined : (given ?? field.default),
  };
}

/**
 * What a row shows as its value: the value that is set or its default, and `set` or `not set` for a secret text, whose value is never shown.
 */
export function shownConfigValue(row: ConfigRow): unknown {
  if (row.secret) return row.isSet ? "set" : "not set";
  return row.value;
}

/**
 * What a save sends, from what the user has typed or chosen. `null` takes away what was set, so that the default counts again. A secret text that is left empty keeps its value, since it is never shown.
 * When any value does not fit its type, nothing is sent, and the problem is named by its field, so that the user can correct it.
 */
export function configChangesOf(
  rows: readonly ConfigRow[],
  drafts: Readonly<Record<string, unknown>>,
): { changes: Record<string, unknown>; problems: Record<string, string> } {
  const problems: Record<string, string> = {};
  const changes: Record<string, unknown> = {};
  for (const row of rows) {
    if (!Object.hasOwn(drafts, row.name)) continue;
    const value = drafts[row.name];
    if (row.secret && value === "") continue;
    const problem = value === null ? undefined : problemWithValue(row.valueType, value);
    if (problem) problems[row.name] = problem;
    else changes[row.name] = value;
  }
  return Object.keys(problems).length > 0 ? { changes: {}, problems } : { changes, problems };
}

/**
 * The name that a page makes for a port or a field whose description has none: the last part of its ID, in words, such as
 * "Brightness" for `light-reading_lamp-brightness`.
 */
export function labelOf(name: string): string {
  const part = name.slice(name.lastIndexOf("-") + 1);
  const words = part.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
