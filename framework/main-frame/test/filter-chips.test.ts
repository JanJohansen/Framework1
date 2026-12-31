import { expect, test } from "bun:test";
import type { Filter } from "@f1/sdk/vue";
import { chipsOf, chosenText, toggled } from "../src/controls/filter-chips.ts";

const filter = (key: string, count = 3, more: Partial<Filter> = {}): Filter => ({ key, title: key, values: Array.from({ length: count }, (_, number) => ({ value: `${key}-${number}`, name: `${key} ${number}` })), ...more });
const keys = ({ always, more }: ReturnType<typeof chipsOf>) => [always.map(({ filter }) => filter.key), more.map(({ filter }) => filter.key)];

test("the first two filters are seen, and the rest are behind a button", () => {
  expect(keys(chipsOf([filter("room"), filter("type"), filter("owner"), filter("floor")], {}))).toEqual([["room", "type"], ["owner", "floor"]]);
});

test("a filter that is used is always seen, and so is one that always has a value", () => {
  const filters = [filter("room"), filter("type"), filter("owner"), filter("which", 3, { usual: "which-0" }), filter("floor"), filter("maker")];
  expect(keys(chipsOf(filters, { floor: ["floor-1"] }))).toEqual([["room", "type", "which", "floor"], ["owner", "maker"]]);
});

test("a single filter is not hidden behind a button, which would take as much room", () => {
  expect(keys(chipsOf([filter("room"), filter("type"), filter("owner")], {}))).toEqual([["room", "type", "owner"], []]);
});

test("a filter with only one value to choose is left out, unless it is used", () => {
  const filters = [filter("room", 1), filter("type", 0), filter("owner")];
  expect(keys(chipsOf(filters, {}))).toEqual([["owner"], []]);
  expect(keys(chipsOf(filters, { room: ["room-0"] }))).toEqual([["room", "owner"], []]);
});

test("a chip says what is chosen, also what is gone, and only how many more after two", () => {
  const room = filter("room", 5);
  expect(chosenText(room, [])).toBe("");
  expect(chosenText(room, ["room-1"])).toBe("room 1");
  expect(chosenText(room, ["room-1", "Attic"])).toBe("room 1, Attic");
  expect(chosenText(room, ["room-1", "room-2", "room-3", "room-4"])).toBe("room 1, room 2 and 2 more");
  expect(chosenText(filter("which", 3, { usual: "which-0" }), [])).toBe("which 0");
});

test("a value is chosen, and chosen again to leave it", () => {
  const several = filter("room", 3, { several: true });
  expect(toggled(several, {}, "room-1")).toEqual({ room: ["room-1"] });
  expect(toggled(several, { room: ["room-1"], type: ["a"] }, "room-2")).toEqual({ room: ["room-1", "room-2"], type: ["a"] });
  expect(toggled(several, { room: ["room-1"], type: ["a"] }, "room-1")).toEqual({ type: ["a"] });
  expect(toggled(filter("room"), { room: ["room-1"] }, "room-2")).toEqual({ room: ["room-2"] });
  expect(toggled(filter("room"), { room: ["room-1"] }, "room-1")).toEqual({});
});

test("the usual value of a filter counts as nothing chosen", () => {
  const which = filter("which", 3, { usual: "which-0" });
  expect(toggled(which, { which: ["which-1"] }, "which-0")).toEqual({});
  expect(toggled(which, {}, "which-1")).toEqual({ which: ["which-1"] });
});
