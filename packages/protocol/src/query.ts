import { prefixOf } from "./address.ts";
import { F1Error } from "./errors.ts";

type Values = string | readonly string[];

/** Which objects to find. All conditions must be true, and a list of values means any of them. */
export interface Query {
  readonly id?: Values;
  /** `lamp` finds every version of the type, and `lamp@1` only that one. */
  readonly type?: Values;
  readonly tags?: { readonly [name: string]: Values };
  /** The tags that an administrator gives, which are searched apart from the owner's tags. */
  readonly userTags?: { readonly [name: string]: Values };
  readonly owner?: Values;
  /** `[true, false]` finds both, which is every object. */
  readonly online?: boolean | readonly boolean[];
}

/** One condition of a query: a property such as `type` or `tags.room`, and the values that it accepts. */
export interface QueryCondition {
  property: string;
  values: string[];
}

const properties = ["id", "type", "owner", "online"];

/** Whether the ID is that of an index object, which holds the matches of a query. */
export function isQueryId(id: string): boolean {
  return prefixOf(id) === "IDX";
}

/** The ID of the index object. It is the same for identical queries, however they are written. */
export function queryId({ tags = {}, userTags = {}, ...others }: Query): string {
  const given: [string, Values | boolean | readonly boolean[] | undefined][] = [
    ...Object.entries(others),
    ...Object.entries(tags).map(([name, values]): [string, Values] => [`tags.${name}`, values]),
    ...Object.entries(userTags).map(([name, values]): [string, Values] => [`userTags.${name}`, values]),
  ];
  const conditions = given
    .filter(([, values]) => values !== undefined)
    .map(([property, values]) => ({ property, values: Array.isArray(values) ? values.map(String) : [String(values)] }));
  if (conditions.length === 0) throw invalid("A query must have at least one condition");
  const empty = conditions.find(({ values }) => values.length === 0);
  if (empty) throw invalid(`The condition "${empty.property}" of a query must have at least one value`);
  return idOf(conditions);
}

/** Reads the conditions from the ID of an index object. */
export function readQueryId(id: string): QueryCondition[] {
  const text = id.slice(prefixOf(id).length + 1);
  if (text === "?" || text.endsWith("=?")) throw invalid(`"${id}", a list of what exists, is not built yet`);
  const conditions = text.split("&").map((condition) => {
    const [property, values, ...rest] = condition.split("=");
    if (!property || !values || rest.length > 0) throw invalid(`"${id}" is not a query. A query looks like "IDX/owner=hue&type=lamp@1"`);
    return { property: decode(property), values: values.split(",").map(decode) };
  });
  const unknown = conditions.find(({ property }) => !properties.includes(property) && !property.startsWith("tags.") && !property.startsWith("userTags."));
  if (unknown) throw invalid(`A query cannot filter on "${unknown.property}"`);
  // Updates are sent with the ID, so everybody must use the same one for the same query.
  const right = idOf(conditions);
  if (right !== id) throw invalid(`The query "${id}" must be written "${right}"`);
  return conditions;
}

/** A property together with one of its values, as one text that cannot be mistaken for another pair. */
export function queryTerm(property: string, value: string): string {
  return `${encode(property)}=${encode(value)}`;
}

function idOf(conditions: { property: string; values: readonly string[] }[]): string {
  const texts = conditions.map(({ property, values }) => `${encode(property)}=${[...new Set(values.map(encode))].sort().join(",")}`);
  return `IDX/${texts.sort().join("&")}`;
}

/** Only what has a meaning in an address or a query is encoded, so that the rest stays readable. */
function encode(text: string): string {
  return text.replace(/[%:=&,?]/g, encodeURIComponent);
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    throw invalid(`"${text}" in a query is not encoded correctly`);
  }
}

function invalid(message: string): F1Error {
  return new F1Error("invalid", message);
}
