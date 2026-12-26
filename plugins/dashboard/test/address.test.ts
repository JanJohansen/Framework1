import { expect, test } from "bun:test";
import { pathOf, placeIn } from "../src/ui/address.ts";

test("the address says which dashboard is open, and whether it fills the screen", () => {
  expect(placeIn("board-3")).toEqual({ board: "dashboard/board-3" });
  expect(placeIn("board-3:full")).toEqual({ board: "dashboard/board-3", isFull: true });
  expect([undefined, ""].map(placeIn)).toEqual([{}, {}]);
  // What cannot be understood is ignored.
  expect(placeIn("board-3:nonsense=1")).toEqual({ board: "dashboard/board-3" });
  expect(["board-3", "board-3:full", undefined].map((path) => pathOf(placeIn(path)))).toEqual(["board-3", "board-3:full", undefined]);
});
