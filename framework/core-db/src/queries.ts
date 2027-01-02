import { queryTerm, readQueryId, replacingPatch, type LiveObject, type ObjectChange, type ObjectSummary, type PlainRecord } from "@f1/protocol";
import { changedParts } from "./changes.ts";

type Matches = Record<string, ObjectSummary>;

interface OpenQuery {
  id: string;
  /** For each condition, the terms of which an object must have at least one. */
  conditions: string[][];
  /** The terms of the rarest condition, under which the query is registered. */
  registeredUnder: string[];
}

/**
 * Finds objects by what they are, and follows the queries that are open. A term is a property with one
 * value, such as `type=lamp@1`. It keeps which objects have each term, and registers each open query under
 * its rarest condition. A change to an object is then checked only against the queries registered under a
 * term that the object has or had.
 */
export interface Queries {
  /** The current matches, also of a query that is not open. */
  find(id: string): Matches;
  /** From now on, `update` tells about changes to the matches. Opening an open query changes nothing. */
  open(id: string): void;
  close(id: string): void;
  openIds(): string[];
  /** To be called when what a query can see of an object has changed. Returns the changes to index objects. */
  update(before: LiveObject | undefined, after: LiveObject | undefined): ObjectChange[];
}

/** `objects` is read whenever a query needs the information about a match. */
export function createQueries(objects: ReadonlyMap<string, LiveObject>): Queries {
  const idsByTerm = new Map<string, Set<string>>();
  const openQueries = new Map<string, OpenQuery>();
  const queriesByTerm = new Map<string, Set<OpenQuery>>();

  function read(id: string): OpenQuery {
    const conditions = readQueryId(id).map(({ property, values }) => values.map((value) => queryTerm(property, value)));
    const count = (terms: string[]) => terms.reduce((sum, term) => sum + (idsByTerm.get(term)?.size ?? 0), 0);
    const registeredUnder = conditions.reduce((rarest, terms) => (count(terms) < count(rarest) ? terms : rarest));
    return { id, conditions, registeredUnder };
  }

  return {
    find(id) {
      const { conditions, registeredUnder } = openQueries.get(id) ?? read(id);
      /** One set for each of the terms, so an object that has several of them is in several sets. */
      const idsWith = (terms: string[]) => terms.flatMap((term) => idsByTerm.get(term) ?? []);
      // There can be many candidates, so they are looked up in the index. Making the terms of each is far slower.
      const otherConditions = conditions.filter((terms) => terms !== registeredUnder).map(idsWith);
      const matches: Matches = {};
      for (const candidates of idsWith(registeredUnder)) {
        for (const candidate of candidates) {
          const meetsAll = otherConditions.every((accepted) => accepted.some((ids) => ids.has(candidate)));
          if (meetsAll) matches[candidate] = summaryOf(objects.get(candidate)!);
        }
      }
      return matches;
    },

    open(id) {
      if (openQueries.has(id)) return;
      const query = read(id);
      openQueries.set(id, query);
      for (const term of query.registeredUnder) addTo(queriesByTerm, term, query);
    },

    close(id) {
      const query = openQueries.get(id);
      openQueries.delete(id);
      for (const term of query?.registeredUnder ?? []) removeFrom(queriesByTerm, term, query!);
    },

    openIds: () => [...openQueries.keys()],

    update(before, after) {
      const id = (before ?? after)!.id;
      const oldTerms = termsOf(before);
      const newTerms = termsOf(after);
      for (const term of oldTerms.difference(newTerms)) removeFrom(idsByTerm, term, id);
      for (const term of newTerms.difference(oldTerms)) addTo(idsByTerm, term, id);

      const affected = new Set([...oldTerms.union(newTerms)].flatMap((term) => [...(queriesByTerm.get(term) ?? [])]));
      const changes: ObjectChange[] = [];
      for (const query of affected) {
        const previous = before && isMatch(query, oldTerms) ? summaryOf(before) : undefined;
        const current = after && isMatch(query, newTerms) ? summaryOf(after) : null;
        const change = changedParts(previous, replacingPatch(previous, current));
        if (change !== undefined) changes.push({ id: query.id, data: { [id]: change } });
      }
      return changes;
    },
  };
}

function isMatch({ conditions }: OpenQuery, terms: ReadonlySet<string>): boolean {
  return conditions.every((accepted) => accepted.some((term) => terms.has(term)));
}

/** Everything that a query can find the object by. A type counts both with and without its version. */
function termsOf(object: LiveObject | undefined): Set<string> {
  const terms = new Set<string>();
  if (!object) return terms;
  const { id, type, tags = {}, userTags = {}, owner, online } = object;
  terms.add(queryTerm("id", id));
  for (const name of type) {
    terms.add(queryTerm("type", name));
    terms.add(queryTerm("type", name.replace(/@[^@]*$/, "")));
  }
  for (const [tag, values] of Object.entries(tags)) {
    for (const value of values) terms.add(queryTerm(`tags.${tag}`, value));
  }
  // A user who tags a lamp wants it to be found like one that its owner has tagged. A query can also ask for the tags of users alone.
  for (const [tag, values] of Object.entries(userTags)) {
    for (const value of values) terms.add(queryTerm(`tags.${tag}`, value)).add(queryTerm(`userTags.${tag}`, value));
  }
  terms.add(queryTerm("owner", owner));
  terms.add(queryTerm("online", String(online)));
  return terms;
}

const summaryParts = ["id", "type", "name", "description", "tags", "userTags", "owner", "online"] as const;

/** Whether a patch of an object changes something that queries find it by or show. */
export function concernsQueries(patch: PlainRecord | null): boolean {
  return patch === null || summaryParts.some((part) => Object.hasOwn(patch, part));
}

/** What a query says about an object that matches. */
export function summaryOf(object: LiveObject): ObjectSummary {
  return Object.fromEntries(summaryParts.filter((part) => object[part] !== undefined).map((part) => [part, object[part]])) as unknown as ObjectSummary;
}

function addTo<Item>(sets: Map<string, Set<Item>>, term: string, item: Item) {
  sets.getOrInsertComputed(term, () => new Set()).add(item);
}

function removeFrom<Item>(sets: Map<string, Set<Item>>, term: string, item: Item) {
  const items = sets.get(term);
  items?.delete(item);
  if (items?.size === 0) sets.delete(term);
}
