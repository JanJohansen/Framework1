import { expect, test } from "bun:test";
import { sizeText } from "../src/size-text.ts";

test("a size is in words, with few digits", () => {
  expect([0, 200, 1500, 45_600, 999_600, 12_340_000, 2.5e9].map(sizeText)).toEqual(["nothing", "under 1 KB", "1.5 KB", "46 KB", "1 MB", "12 MB", "2.5 GB"]);
});
