/**
 * What is inside a program in Architecture. An object is inside another when a tag of it holds the ID of the other and both have the same
 * owner, such as an outlet that has the tag `part-of` with the ID of its power strip. An object whose tags name no such object stands alone, and so
 * does each object of a circle of objects that name each other. Plain functions, so that the rules are tested without the page.
 */

/** What the rules need of an object: its ID, its owner, and its tags, where a tag holds a list of IDs. */
export interface ObjectFacts {
  readonly id: string;
  readonly ownerId: string;
  readonly tags: Readonly<Record<string, readonly string[]>>;
}

/** One object inside a program, with how deep it is inside others: 0 for an object at the top. */
export interface InsideItem {
  readonly objectId: string;
  readonly depth: number;
}

/** What is inside one program: the objects that are shown in order, and how many of its other objects are not shown. */
export interface InsideOfProgram {
  readonly items: readonly InsideItem[];
  readonly otherCount: number;
}

/**
 * The object that holds each object, by object ID: the first one in its tags that has the same owner. An object in a circle of holders has no
 * holder, so that each object of the circle stands alone.
 */
export function holdersOf(objects: readonly ObjectFacts[]): Map<string, string> {
  const sorted = [...objects].sort((first, second) => (first.id < second.id ? -1 : first.id > second.id ? 1 : 0));
  const ownerOf = new Map(objects.map(({ id, ownerId }) => [id, ownerId]));
  const holderOf = new Map<string, string>();
  for (const { id, ownerId, tags } of sorted) {
    const holder = Object.values(tags).flat().find((other) => other !== id && ownerOf.get(other) === ownerId);
    if (holder !== undefined) holderOf.set(id, holder);
  }
  for (const { id } of sorted) {
    const chain = [id];
    let current = holderOf.get(id);
    while (current !== undefined && !chain.includes(current)) {
      chain.push(current);
      current = holderOf.get(current);
    }
    // Only a chain that comes back to its first object is a circle. Each object of it then has no holder.
    if (current === id) for (const member of chain) holderOf.delete(member);
  }
  return holderOf;
}

/**
 * What is inside a program, whose objects are those of `ownerName`. The items are the objects that somebody uses now, with the
 * objects that hold them, so that a strip that is not used is still shown above the outlet that is. Items are in order from the
 * top, each object followed by what is inside it.
 */
export function insideOf(ownerName: string, objects: readonly ObjectFacts[], usedIds: ReadonlySet<string>): InsideOfProgram {
  const owned = objects.filter(({ ownerId }) => ownerId === ownerName);
  const ownedIds = new Set(owned.map(({ id }) => id));
  const holderOf = holdersOf(owned);
  const shown = new Set<string>();
  for (const id of usedIds) {
    let current: string | undefined = ownedIds.has(id) ? id : undefined;
    while (current !== undefined && !shown.has(current)) {
      shown.add(current);
      current = holderOf.get(current);
    }
  }
  const childrenOf = new Map<string, string[]>();
  const roots: string[] = [];
  for (const id of [...shown].sort()) {
    const holder = holderOf.get(id);
    if (holder === undefined) roots.push(id);
    else childrenOf.set(holder, [...(childrenOf.get(holder) ?? []), id]);
  }
  const items: InsideItem[] = [];
  const visit = (id: string, depth: number) => {
    items.push({ objectId: id, depth });
    for (const child of childrenOf.get(id) ?? []) visit(child, depth + 1);
  };
  roots.forEach((id) => visit(id, 0));
  return { items, otherCount: owned.length - shown.size };
}
