import { frameworkName, linkType, type ObjectSummary } from "@f1/protocol";
import type { ObjectQuery } from "./queries.ts";
import type { Subscription } from "./subscriptions.ts";

interface TypeScope {
  subscribe(query: ObjectQuery, parts: readonly string[]): Subscription<unknown, never, never>;
}

/**
 * Tells which objects are system objects: those that are only there for F1 or a plugin to work, such as clients, types, links and what makes dashboards. A list leaves them out until the user asks
 * for them. They are those of F1 itself, and those of a type with `isSystem`. In a Vue component, give it what `useF1` returns, and what is worked out follows the types.
 */
export function systemObjectsFrom(f1: object): (object: Pick<ObjectSummary, "owner" | "type">) => boolean {
  // What the subscription gives depends on the query, which the type of `subscribe` cannot say for a part inside the definition.
  const types = (f1 as TypeScope).subscribe({ type: "type@1" }, ["definition.isSystem"]) as Subscription<Record<string, { definition?: { isSystem?: boolean } }>>;
  const isOfSystem = (type: string) => type === linkType || types.data?.[`type/${type}`]?.definition?.isSystem === true;
  return ({ owner, type }) => owner === frameworkName || type.some(isOfSystem);
}
