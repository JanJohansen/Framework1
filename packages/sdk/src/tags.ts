import { compareNames, inWords } from "./type-names.ts";

/** The tags of an object: a name with one or more values, such as `room` with "Kitchen". */
export type Tags = Readonly<Record<string, readonly string[]>>;

/** What is needed of an object to know its tags. */
export interface TaggedObject {
  readonly id: string;
  readonly tags?: Tags;
  readonly userTags?: Tags;
}

/** The tags of an object as people use them. The one that an administrator has given counts instead of the owner's with the same name, since a user knows better where a lamp is. */
export const tagsOf = ({ tags, userTags }: Omit<TaggedObject, "id">): Tags => ({ ...tags, ...userTags });

/** The values of one tag. There are none when the object is without it, or when no tag is given. */
export const tagValues = (object: Omit<TaggedObject, "id">, tag: string | undefined): readonly string[] => (tag === undefined ? [] : (object.userTags?.[tag] ?? object.tags?.[tag] ?? []));

/** A tag gets a filter only when it has at most this many values, since a longer one would be as long as the list. */
const maximumValues = 50;
/** Up to this many values are always few enough, even when most objects have their own. */
const fewValues = 10;

/** The names of the tags that are worth a filter, sorted by name. `given` has the tags of each object. One with a different value for nearly every object is not worth it. */
export function tagsWithFewValues(given: Iterable<Tags>): string[] {
  const found = new Map<string, { values: Set<string>; holders: number }>();
  for (const tags of given) {
    for (const [name, values] of Object.entries(tags)) {
      if (values.length === 0) continue;
      const entry = found.get(name) ?? { values: new Set<string>(), holders: 0 };
      entry.holders++;
      for (const value of values) entry.values.add(value);
      found.set(name, entry);
    }
  }
  return [...found].filter(([, { values, holders }]) => values.size <= maximumValues && (values.size <= fewValues || values.size * 2 <= holders)).map(([name]) => name).sort(compareNames);
}

/** The names of the tags that lead to other objects, since one of their values is the ID of one. One follows them, and does not filter by them. */
export function tagsThatLead(given: Iterable<Tags>, isObject: (id: string) => boolean): Set<string> {
  const found = new Set<string>();
  for (const tags of given) for (const [name, values] of Object.entries(tags)) if (!found.has(name) && values.some(isObject)) found.add(name);
  return found;
}

/** A tag that objects can be filtered or grouped by. */
export interface TagFilter {
  readonly tag: string;
  /** Such as "Room" for `room`. */
  readonly title: string;
  /** Every value that an object has, sorted. */
  readonly values: readonly string[];
}

/**
 * The tags that objects can be filtered and grouped by, with the same rule everywhere in F1: those with few enough values that do not lead to other objects. `first` is
 * the tag that the app groups by, which comes before the others. `all` is every object that there is, when `listed` is only some of them.
 */
export function tagFilters(listed: readonly TaggedObject[], { first, all = listed }: { first?: string | undefined; all?: readonly TaggedObject[] } = {}): TagFilter[] {
  const ids = new Set(all.map(({ id }) => id));
  const given = listed.map(tagsOf);
  const leading = tagsThatLead(given, (id) => ids.has(id));
  return tagsWithFewValues(given)
    .filter((tag) => !leading.has(tag))
    .map((tag): TagFilter => ({ tag, title: inWords(tag), values: [...new Set(given.flatMap((tags) => tags[tag] ?? []))].sort(compareNames) }))
    .sort((one, other) => Number(other.tag === first) - Number(one.tag === first));
}
