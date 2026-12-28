import { applyPatch, F1Error, parseAddress, queryId, type InputState, type LiveObject, type ObjectSummary, type OutputState } from "@f1/protocol";
import type { State, TypeReference, ValueOf } from "./define.ts";
import { patchBetween, type PatchOf } from "./patches.ts";
import { callListener, type AddressSubscription, type Subscription } from "./subscriptions.ts";

type OneOrMore<Value> = Value | readonly Value[];

/** Which objects to find. All conditions must be true, and a list of values means any of them. */
export interface ObjectQuery<Types extends OneOrMore<TypeReference> = OneOrMore<TypeReference>> {
  id?: OneOrMore<string>;
  /** A definition, or a name. `lamp` finds every version of the type, and `lamp@1` only that one. */
  type?: Types;
  tags?: Record<string, OneOrMore<string>>;
  userTags?: Record<string, OneOrMore<string>>;
  owner?: OneOrMore<string>;
  /** `[true, false]` finds both, which is every object. */
  online?: boolean | readonly boolean[];
}

/** The names of the outputs or inputs that the parts lead to, such as `on` for `outputs.on.value`. */
type PortsIn<Part, Side extends "inputs" | "outputs"> = Part extends `${Side}.${infer Path}`
  ? Path extends `${infer Name}.${string}`
    ? Name
    : Path
  : Part extends Side
    ? string
    : never;

/** The value of an output, if every type in the query says what it is. An object can otherwise have something else there. */
type ValueIn<Type, Name> = Name extends "error"
  ? string[]
  : Type extends { readonly outputs: infer Outputs }
    ? Name extends keyof Outputs
      ? Outputs[Name] extends { readonly valueType: infer Value }
        ? ValueOf<Value>
        : unknown
      : unknown
    : unknown;

type TypeIn<Types> = Types extends readonly (infer Type)[] ? Type : Types;

/** An object that matches a query, with the parts that were asked for. */
export type Match<Types, Part extends string> = ObjectSummary &
  Pick<LiveObject, Extract<Part, "description" | "definition" | "calls">> &
  ([PortsIn<Part, "inputs">] extends [never] ? {} : { inputs: { [Name in PortsIn<Part, "inputs">]?: InputState } }) &
  ([PortsIn<Part, "outputs">] extends [never] ? {} : { outputs: { [Name in PortsIn<Part, "outputs">]?: State<ValueIn<TypeIn<Types>, Name>> } });

/**
 * The matches of a query, by their ID. `data` is empty until they have arrived. `onChange` gives only what has changed since the last time, by the ID of the object: all
 * of one that is new, only the difference of one that was there, and `null` for one that is gone or no longer matches.
 */
export type QuerySubscription<Types, Part extends string> = Subscription<Record<string, Match<Types, Part>>, never, Record<string, PatchOf<Match<Types, Part>> | null>>;

type AnyMatch = ObjectSummary & { inputs?: Record<string, InputState>; outputs?: Record<string, OutputState> };

/** A match and the subscriptions to the parts of it. */
interface Followed {
  summary: ObjectSummary;
  parts: { path: string[]; subscription: AddressSubscription }[];
}

/** The ID of the index object that holds the matches. */
export function idOfQuery({ type, ...others }: ObjectQuery): string {
  const nameOf = (reference: TypeReference) => (typeof reference === "string" ? reference : reference.name);
  const names = Array.isArray(type) ? type.map(nameOf) : type && nameOf(type as TypeReference);
  return queryId({ ...others, type: names });
}

/**
 * Subscribes to a query, and to the parts of each match for as long as it matches. The hub sends the
 * query and each part once, since `subscribe` shares them with the rest of the program. This puts them
 * together. A match is shown when all its parts have arrived, so that a value on its way is not taken
 * for one that is missing.
 */
export function subscribeToQuery(
  subscribe: (address: string) => AddressSubscription,
  query: ObjectQuery,
  parts: readonly string[],
): Subscription<Record<string, AnyMatch>, never, Record<string, PatchOf<AnyMatch> | null>> {
  for (const part of parts) requirePart(part);
  const summaries = subscribe(idOfQuery(query));
  const followed = new Map<string, Followed>();
  const listeners: ((patch: Record<string, PatchOf<AnyMatch> | null>) => void)[] = [];
  let data: Record<string, AnyMatch> = {};
  /** The matches that have changed since the data was put together. */
  const changed = new Set<string>();
  /** What the listeners know, and the matches that can be different since then. */
  let told: Record<string, AnyMatch> = {};
  const toTell = new Set<string>();
  /** Nobody has been told of the first answer yet, which can be that nothing matches. */
  let isFirst = false;
  let willTell = false;
  let isCancelled = false;

  /** What arrives in one message is put together before the listeners are told. */
  function tellLater() {
    if (willTell) return;
    willTell = true;
    queueMicrotask(() => {
      willTell = false;
      refresh();
      const patch = Object.fromEntries([...toTell].flatMap((id) => {
        const change = patchBetween(told[id], data[id]) as PatchOf<AnyMatch> | null | undefined;
        return change === undefined ? [] : [[id, change]];
      }));
      told = data;
      toTell.clear();
      if (!isFirst && Object.keys(patch).length === 0) return;
      isFirst = false;
      for (const listener of listeners) {
        if (!isCancelled) callListener(listener, patch);
      }
    });
  }

  function change(id: string) {
    changed.add(id);
    tellLater();
  }

  function follow(id: string, summary: ObjectSummary) {
    const subscribed = parts.map((part) => ({ path: part.split("."), subscription: subscribe(`${id}:${part}`) }));
    followed.set(id, { summary, parts: subscribed });
    for (const { subscription } of subscribed) {
      subscription.onChange(() => change(id));
      subscription.onAnswer(() => change(id));
    }
  }

  /** Follows new matches, and leaves those that no longer match. */
  function review() {
    const found = (summaries.data ?? {}) as Record<string, ObjectSummary>;
    for (const [id, { parts }] of [...followed]) {
      if (Object.hasOwn(found, id)) continue;
      followed.delete(id);
      for (const { subscription } of parts) subscription.cancel();
      change(id);
    }
    for (const [id, summary] of Object.entries(found)) {
      const match = followed.get(id);
      // A summary that has not changed is still the same object.
      if (match?.summary === summary) continue;
      if (match) match.summary = summary;
      else follow(id, summary);
      change(id);
    }
  }

  function refresh() {
    for (const id of changed) {
      const match = followed.get(id);
      if (match && !match.parts.every(({ subscription }) => subscription.isAnswered)) continue;
      if (!match && !Object.hasOwn(data, id)) continue;
      const { [id]: _, ...others } = data;
      data = match ? { ...data, [id]: assemble(match) } : others;
      toTell.add(id);
    }
    changed.clear();
  }

  summaries.onChange(review);
  summaries.onAnswer(() => {
    if (followed.size > 0) return;
    isFirst = true;
    tellLater();
  });
  review();

  return {
    get data() {
      if (!isCancelled) refresh();
      return data;
    },
    get ready() {
      return summaries.ready.then(async () => {
        await Promise.all([...followed.values()].flatMap(({ parts }) => parts.map(({ subscription }) => subscription.ready)));
      });
    },
    onChange(listener) {
      listeners.push(listener);
    },
    onEvent() {
      throw new F1Error("invalid", "A query has no events. Subscribe to the address of the event instead");
    },
    onLost() {
      throw new F1Error("invalid", "A query has no events, so it cannot lose any");
    },
    cancel() {
      if (isCancelled) return;
      refresh();
      isCancelled = true;
      summaries.cancel();
      for (const { parts } of followed.values()) for (const { subscription } of parts) subscription.cancel();
    },
  };
}

function assemble({ summary, parts }: Followed): AnyMatch {
  // They are there also when the object has none of the ports that were asked for.
  const sides = ["inputs", "outputs"].filter((side) => parts.some(({ path }) => path[0] === side));
  let match: unknown = { ...summary, ...Object.fromEntries(sides.map((side) => [side, {}])) };
  for (const { path, subscription } of parts) {
    if (subscription.data === undefined) continue;
    match = applyPatch(match, path.reduceRight((inner, key) => ({ [key]: inner }), subscription.data));
  }
  return match as AnyMatch;
}

/** Fails for a part that cannot be a path in an address, before anything is subscribed to. */
function requirePart(part: string) {
  parseAddress(`any/object:${part}`);
}
