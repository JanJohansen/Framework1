import type { TypeNaming } from "@f1/protocol";
import type { ObjectQuery } from "./queries.ts";
import type { Subscription } from "./subscriptions.ts";

/**
 * What people call the types of objects, so that every part of a page uses the same names. Get one with `typeNamesFrom`. A type that says nothing about it gets a
 * name from its ID, such as "Heat pump" for `acme.heat-pump@1`.
 */
export interface TypeNames {
  /** The name of one object of the type, such as "Lamp" for `light@1`. */
  one(type: string): string;
  /** The name of several, such as "Lamps". */
  several(type: string): string;
  /** Each of the types once, to choose from, sorted by name. Two with the same name also have their ID, so that they can be told apart. */
  choices(types: Iterable<string>, number?: "one" | "several"): { value: string; name: string }[];
}

/** The order of names as people read them, so that "Lamp 2" comes before "Lamp 10". */
export const { compare: compareNames } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Makes the names from what `namesOf` finds for a type. Most use `typeNamesFrom` instead. */
export function typeNamesIn(namesOf: (type: string) => TypeNaming | undefined): TypeNames {
  const names: Pick<TypeNames, "one" | "several"> = {
    one: (type) => namesOf(type)?.one ?? nameFromId(type),
    several(type) {
      const { one, several = one } = namesOf(type) ?? {};
      return several ?? nameFromId(type);
    },
  };
  return {
    ...names,
    choices(types, number = "one") {
      const named = [...new Set(types)].map((value) => ({ value, name: names[number](value) }));
      const count = Map.groupBy(named, ({ name }) => name);
      return named.map(({ value, name }) => ({ value, name: count.get(name)!.length > 1 ? `${name} (${value})` : name })).sort((first, second) => compareNames(first.name, second.name));
    },
  };
}

interface NamingScope {
  subscribe(query: ObjectQuery, parts: readonly string[]): Subscription<unknown, never, never>;
}

/**
 * The names as F1 has them, and `onChange`, which tells when there are others. In a Vue component, give it what `useF1` returns, and what is worked out from the names
 * follows them. Until F1 has answered, the names are made from the IDs.
 */
export function typeNamesFrom(f1: object): TypeNames & { onChange(listener: () => void): void } {
  // What the subscription gives depends on the query, which the type of `subscribe` cannot say for a part inside the definition.
  const types = (f1 as NamingScope).subscribe({ type: "type@1" }, ["definition.names"]) as Subscription<Record<string, { definition?: { names?: TypeNaming } }>>;
  return { ...typeNamesIn((type) => types.data?.[`type/${type}`]?.definition?.names), onChange: (listener) => types.onChange(() => listener()) };
}

/** Such as "Dimmable light" for `dimmable-light@1`. The names in code are in American English, and the texts of F1 are not. */
function nameFromId(type: string): string {
  return inWords(type.replace(/@\d+$/, "").replace(/^.*\./, "").replace(/\bcolor\b/g, "colour"));
}

/** A name in code as people read it, such as "Connected via" for `connected-via` and "Software version" for `softwareVersion`. */
export function inWords(name: string): string {
  const words = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
