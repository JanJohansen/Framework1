import type { TypeNames } from "@f1/sdk";
import { finder, type ListedObject } from "./palette.ts";

/** What is known about the object that is to be replaced. */
export interface WantedObject {
  readonly type: readonly string[];
  readonly name?: string;
  readonly room?: readonly string[];
}

export interface Candidate {
  readonly id: string;
  readonly name: string;
  /** What it is and where, such as "Lamp, Kitchen". */
  readonly detail: string;
  /** Whether it is of the same type as the one that is to be replaced. */
  readonly isSameType: boolean;
}

export const roomsOf = ({ tags, userTags }: Pick<ListedObject, "tags" | "userTags">): readonly string[] => userTags?.room ?? tags?.room ?? [];
const isSameText = (first: string | undefined, second: string | undefined) => first !== undefined && first.trim().toLowerCase() === second?.trim().toLowerCase();
/** The first type of an object says what it is. The others, such as `device@1`, are often shared by things that are quite different. */
const isSameType = (object: Pick<ListedObject, "type">, wanted: WantedObject) => wanted.type[0] !== undefined && object.type.includes(wanted.type[0]);
const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** What an object is and where, in words. */
export const detailOf = (type: readonly string[], rooms: readonly string[], typeNames: TypeNames) => [type[0] === undefined ? "Other" : typeNames.one(type[0]), ...rooms].join(", ");

/** Everything that could come in place of an object, the best first: of the same type, then with the same name, then with most in common. */
export function sortedCandidates(objects: readonly ListedObject[], wanted: WantedObject, search: string, typeNames: TypeNames): Candidate[] {
  const isFound = finder(search);
  return objects
    .map((object) => {
      const { id, name = id, type } = object;
      const rooms = roomsOf(object);
      const isSame = isSameType(object, wanted);
      const order = [isSame, isSameText(name, wanted.name), type.filter((each) => wanted.type.includes(each)).length, rooms.some((room) => wanted.room?.includes(room))].map(Number);
      return { candidate: { id, name, detail: detailOf(type, rooms, typeNames), isSameType: isSame }, order };
    })
    .filter(({ candidate: { id, name, detail } }) => isFound(id, name, detail))
    .sort((first, second) => second.order.map((each, place) => each - first.order[place]!).find((difference) => difference !== 0) ?? compare(first.candidate.name, second.candidate.name))
    .map(({ candidate }) => candidate);
}

/** The one that most likely is the same thing here: it has the same name and is of the same type. With several of them, the user has to choose. */
export function suggestedObject(objects: readonly ListedObject[], wanted: WantedObject): string | undefined {
  const found = objects.filter((object) => isSameText(object.name, wanted.name) && isSameType(object, wanted));
  return found.length === 1 ? found[0]!.id : undefined;
}
