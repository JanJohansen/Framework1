import { expect, test } from "bun:test";
import { boardOfTarget, hrefOf, targetFrom } from "../src/types/page-link.ts";

const page = "http://192.168.1.5:3000/#/dashboard/board-1";

test("an address in F1 is kept without the server, since F1 can be opened by another name", () => {
  expect(targetFrom(" http://192.168.1.5:3000/#/history/browse:view=history/view-2 ", page)).toBe("#/history/browse:view=history/view-2");
  expect(targetFrom("#/explorer/hue/lamp", page)).toBe("#/explorer/hue/lamp");
});

test("a page on the web is kept as it is, and anything else is refused", () => {
  expect(targetFrom("https://example.com/a?b=1#/c", page)).toBe("https://example.com/a?b=1#/c");
  expect(targetFrom("example.com", page)).toBeUndefined();
  for (const wrong of ["", "javascript:alert(1)", "data:text/html,x", "#", "file:///c:/x"]) expect(targetFrom(wrong, page)).toBeUndefined();
});

test("a link to a dashboard stays in full screen", () => {
  expect(boardOfTarget("#/dashboard/board-3")).toBe("dashboard/board-3");
  expect(boardOfTarget("#/dashboard/board-3:full")).toBeUndefined();
  expect(boardOfTarget("#/explorer/hue/lamp")).toBeUndefined();
  expect(hrefOf("#/dashboard/board-3", true)).toBe("#/dashboard/board-3:full");
  expect(hrefOf("#/dashboard/board-3", false)).toBe("#/dashboard/board-3");
  expect(hrefOf("#/explorer/hue/lamp", true)).toBe("#/explorer/hue/lamp");
});
