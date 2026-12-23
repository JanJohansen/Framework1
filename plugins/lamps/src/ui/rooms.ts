import type { Match } from "@f1/sdk";

export interface Room<Item> {
  /** Missing for what is in no room. */
  room: string | undefined;
  objects: Item[];
}

const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Groups objects by their tag `room` and sorts them by name. Those without a room come last. */
export function groupByRoom<Item extends Pick<Match<unknown, never>, "id" | "name" | "tags">>(objects: readonly Item[]): Room<Item>[] {
  const inRooms = objects.flatMap((object) => (object.tags?.room ?? [undefined]).map((room) => ({ room, object })));
  const rooms = [...Map.groupBy(inRooms, ({ room }) => room)].map(([room, members]) => ({
    room,
    objects: members.map(({ object }) => object).sort(byName),
  }));
  return rooms.sort((first, second) => {
    if (first.room === undefined || second.room === undefined) return first.room === undefined ? 1 : -1;
    return compare(first.room, second.room);
  });
}

/** For sorting objects by what they are called on the screen. */
export function byName(first: Named, second: Named): number {
  return compare(nameOf(first), nameOf(second));
}

type Named = { name?: string; id: string };

/** What to call the object on the screen. */
export function nameOf({ name, id }: Named): string {
  return name ?? id;
}
