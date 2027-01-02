import { F1Error, prefixOf, problemWithArguments, type AccessLevel, type CallDefinition, type PlainRecord } from "@f1/protocol";

/** A call on the objects that F1 itself owns. `name` is what follows the slash in the ID, and the arguments have been checked. */
export interface OwnCall {
  readonly definition: CallDefinition;
  /** How much access to the object it needs. Nearly all calls of F1 decide something for others, so without this it needs `administer`. */
  readonly needs?: "use" | "change";
  /**
   * Fails with an `F1Error` if it cannot be done now, and is finished when everything is saved. What it returns
   * is done when the caller has got the answer, since it can end the connection of the caller itself.
   *
   * `change` is a patch of the object that the call is on. It must be used instead of `patch` of the hub, which would wait
   * for its turn among the messages, and that comes only after the call. For other objects of F1, `asked.write` does the same.
   */
  carryOut(name: string, given: PlainRecord, change: (data: object) => Promise<void>, asked: AskedBy): Promise<void | (() => Promise<void>) | OwnResult>;
}

/** What the caller gets, for a call that has a result. */
export interface OwnResult {
  readonly result: unknown;
}

/** Creates or replaces an object that F1 itself owns, or removes it with `null`, while it is the turn of whoever has got this function. */
export type WriteNow = (id: string, data: object | null) => Promise<void>;

/** Who makes a call. */
export interface AskedBy {
  /** The name of the client. */
  readonly client: string;
  /** The ID of its role, such as `role/guest`. */
  readonly role: string;
  readonly write: WriteNow;
}

/** The calls on the objects whose IDs begin the same, by their names. */
export type OwnCalls = Readonly<Record<string, OwnCall>>;

/** Which call is asked for, and by whom. */
export interface AskedCall extends AskedBy {
  id: string;
  call: string;
  given: PlainRecord;
  change(data: object): Promise<void>;
}

/** What `calls` of an object that has these calls is. */
export function callsOn(calls: OwnCalls): Record<string, {}> {
  return Object.fromEntries(Object.keys(calls).map((name) => [name, {}]));
}

/** What the definition of its type says about them, also which access level each needs. */
export function definitionOf(calls: OwnCalls): Record<string, CallDefinition> {
  return Object.fromEntries(Object.entries(calls).map(([name, { definition, needs }]) => [name, { ...definition, accessLevel: needs ?? "administer" }]));
}

/**
 * Answers a call on an object of F1 by the same rules as the SDK does for other owners. `ownCalls` has the calls
 * by the ID of the object, or by what the IDs begin with, such as `client`. Returns the result, or what is to be done
 * after the answer, if there is either. `requireAccess` fails if the client may not do it.
 */
export async function answerOwnCall(ownCalls: ReadonlyMap<string, OwnCalls>, { id, call, given, change, ...asked }: AskedCall, requireAccess: (needed: AccessLevel) => Promise<void>): ReturnType<OwnCall["carryOut"]> {
  const prefix = prefixOf(id);
  const found = (ownCalls.get(id) ?? ownCalls.get(prefix))?.[call];
  if (!found) throw new F1Error("not-found", `"${id}" has no call "${call}" right now`);
  await requireAccess(found.needs ?? "administer");
  const problem = problemWithArguments(found.definition, given);
  if (problem !== undefined) throw new F1Error("invalid", problem);
  return found.carryOut(id.slice(prefix.length + 1), given, change, asked);
}
