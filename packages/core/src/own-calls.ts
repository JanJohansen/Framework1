import { F1Error, prefixOf, problemWithArguments, type CallDefinition, type PlainRecord } from "@f1/protocol";

/** A call on the objects that F1 itself owns. `name` is what follows the slash in the ID, and the arguments have been checked. */
export interface OwnCall {
  readonly definition: CallDefinition;
  /** Fails with an `F1Error` if it cannot be done now, and is finished when everything is saved. */
  carryOut(name: string, given: PlainRecord): Promise<void>;
}

/** The calls of one kind of object, by their names. */
export type OwnCalls = Readonly<Record<string, OwnCall>>;

/** What `calls` of an object that has these calls is. */
export function callsOn(calls: OwnCalls): Record<string, {}> {
  return Object.fromEntries(Object.keys(calls).map((name) => [name, {}]));
}

/** What the definition of its type says about them. */
export function definitionOf(calls: OwnCalls): Record<string, CallDefinition> {
  return Object.fromEntries(Object.entries(calls).map(([name, { definition }]) => [name, definition]));
}

/**
 * Answers a call on an object of F1 by the same rules as the SDK does for other owners. `kinds` has the calls
 * by what the IDs begin with, such as `client`. All of them are for administrators.
 */
export async function answerOwnCall(kinds: Readonly<Record<string, OwnCalls>>, id: string, call: string, given: PlainRecord, isAdministrator: boolean): Promise<void> {
  const prefix = prefixOf(id);
  const found = kinds[prefix]?.[call];
  if (!found) throw new F1Error("not-found", `"${id}" has no call "${call}" right now`);
  if (!isAdministrator) throw new F1Error("not-allowed", "Only an administrator can do this");
  const problem = problemWithArguments(found.definition, given);
  if (problem !== undefined) throw new F1Error("invalid", problem);
  await found.carryOut(id.slice(prefix.length + 1), given);
}
