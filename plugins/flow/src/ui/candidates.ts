import { compareNames, tagsOf, tagValues, type Tags, type TypeNames } from "@f1/sdk";
import { finder, type ListedObject } from "./palette.ts";

/** What is known about the object that is to be replaced. */
export interface WantedObject {
  readonly type: readonly string[];
  readonly name?: string;
  readonly tags?: Tags;
}

export interface Candidate {
  readonly id: string;
  readonly name: string;
  /** What it is and where, such as "Lamp, Kitchen". */
  readonly detail: string;
  /** Whether it is of the same type as the one that is to be replaced. */
  readonly isSameType: boolean;
}

/** What people call things here: how types are called, and the tag that says where something belongs. */
export interface Wording {
  readonly typeNames: TypeNames;
  readonly groupBy: string | undefined;
}

const isSameText = (first: string | undefined, second: string | undefined) => first !== undefined && first.trim().toLowerCase() === second?.trim().toLowerCase();
/** The first type of an object says what it is. The others, such as `device@1`, are often shared by things that are quite different. */
const isSameType = (object: Pick<ListedObject, "type">, wanted: WantedObject) => wanted.type[0] !== undefined && object.type.includes(wanted.type[0]);

/** What an object is and where it belongs, in words. */
export const detailOf = (type: readonly string[], tags: Tags, { typeNames, groupBy }: Wording) => [type[0] === undefined ? "Other" : typeNames.one(type[0]), ...tagValues({ tags }, groupBy)].join(", ");

/** How many tags two objects have in common, with the same value. */
const commonTags = (tags: Tags, others: Tags = {}) => Object.entries(tags).filter(([tag, values]) => values.some((value) => others[tag]?.includes(value))).length;

/** Everything that could come in place of an object, the best first: of the same type, then with the same name, then with most in common. */
export function sortedCandidates(objects: readonly ListedObject[], wanted: WantedObject, search: string, wording: Wording): Candidate[] {
  const isFound = finder(search);
  return objects
    .map((object) => {
      const { id, name = id, type } = object;
      const tags = tagsOf(object);
      const isSame = isSameType(object, wanted);
      const order = [isSame, isSameText(name, wanted.name), type.filter((each) => wanted.type.includes(each)).length, commonTags(tags, wanted.tags)].map(Number);
      return { candidate: { id, name, detail: detailOf(type, tags, wording), isSameType: isSame }, order };
    })
    .filter(({ candidate: { id, name, detail } }) => isFound(id, name, detail))
    .sort((first, second) => second.order.map((each, place) => each - first.order[place]!).find((difference) => difference !== 0) ?? compareNames(first.candidate.name, second.candidate.name))
    .map(({ candidate }) => candidate);
}

/**
 * The one that most likely is the same thing here: it has the same name and is of the same type. Of several of them, it is the one with the most tags in common, such as
 * the lamp that is in the same room. When no one of them has more than the others, the user has to choose.
 */
export function suggestedObject(objects: readonly ListedObject[], wanted: WantedObject): string | undefined {
  const found = objects
    .filter((object) => isSameText(object.name, wanted.name) && isSameType(object, wanted))
    .map((object) => ({ id: object.id, common: commonTags(tagsOf(object), wanted.tags) }))
    .sort((first, second) => second.common - first.common);
  return found.length === 1 || (found.length > 1 && found[0]!.common > found[1]!.common) ? found[0]!.id : undefined;
}
