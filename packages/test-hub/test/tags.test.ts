import { expect, test } from "bun:test";
import { tagFilters, tagsOf, tagValues, type TaggedObject } from "@f1/sdk";

// Every list of objects offers the same tags, whatever they are called.
const object = (id: string, tags: TaggedObject["tags"] = {}, userTags: TaggedObject["userTags"] = {}): TaggedObject => ({ id, tags, userTags });

test("what a user has given counts instead of the owner's tag with the same name", () => {
  const lamp = object("hue/lamp", { room: ["Kitchen"], floor: ["Ground floor"] }, { room: ["Hall", "Attic"] });
  expect(tagsOf(lamp)).toEqual({ room: ["Hall", "Attic"], floor: ["Ground floor"] });
  expect([tagValues(lamp, "room"), tagValues(lamp, "floor"), tagValues(lamp, "colour"), tagValues(lamp, undefined)]).toEqual([["Hall", "Attic"], ["Ground floor"], [], []]);
});

test("each tag with few values is a filter, the one that the app groups by first and the others by name", () => {
  const objects = [object("a", { room: ["Kitchen"], project: ["Website"] }), object("b", { room: ["Attic"] }, { "used-by": ["Children"] }), object("c")];
  expect(tagFilters(objects, { first: "room" })).toEqual([
    { tag: "room", title: "Room", values: ["Attic", "Kitchen"] },
    { tag: "project", title: "Project", values: ["Website"] },
    { tag: "used-by", title: "Used by", values: ["Children"] },
  ]);
  expect(tagFilters(objects).map(({ tag }) => tag)).toEqual(["project", "room", "used-by"]);
});

test("a tag with another value for nearly every object is no filter, and neither is one that leads to objects", () => {
  const numbered = Array.from({ length: 30 }, (_, number) => object(`hue/${number}`, { serial: [`s-${number}`], shelf: [`shelf ${number % 12}`], "part-of": ["hue/0"], hub: ["gone/hub"] }));
  expect(tagFilters(numbered).map(({ tag }) => tag)).toEqual(["hub", "shelf"]);
  // What a tag leads to can be left out of the list itself.
  expect(tagFilters(numbered, { all: [...numbered, object("gone/hub")] }).map(({ tag }) => tag)).toEqual(["shelf"]);
});
