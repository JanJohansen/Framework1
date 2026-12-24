import { expect, test } from "bun:test";
import { userTagAfterAdding, userTagAfterRemoving } from "../src/ui/user-tags.ts";

test("adding a value gives the whole list of the tag, and nothing when the name, the value or the value itself is already there", () => {
  expect(userTagAfterAdding({ zone: ["upstairs"] }, "zone", "cellar")).toEqual(["upstairs", "cellar"]);
  expect(userTagAfterAdding({}, "zone", "cellar")).toEqual(["cellar"]);
  expect(userTagAfterAdding({ zone: ["upstairs"] }, "zone", "upstairs")).toBeUndefined();
  expect(userTagAfterAdding({}, "  ", "cellar")).toBeUndefined();
  expect(userTagAfterAdding({}, "zone", "")).toBeUndefined();
});

test("removing a value gives the rest of the list, and null when none is left, which removes the tag", () => {
  expect(userTagAfterRemoving({ zone: ["upstairs", "cellar"] }, "zone", "cellar")).toEqual(["upstairs"]);
  expect(userTagAfterRemoving({ zone: ["upstairs"] }, "zone", "upstairs")).toBeNull();
  expect(userTagAfterRemoving({ zone: ["upstairs"] }, "zone", "hall")).toBeUndefined();
});

test("a tag can have a name that every object of JavaScript knows", () => {
  expect(userTagAfterAdding({}, "constructor", "Philips")).toEqual(["Philips"]);
  expect(userTagAfterRemoving({}, "constructor", "Philips")).toBeUndefined();
});
