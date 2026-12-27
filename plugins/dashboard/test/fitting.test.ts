import { expect, test } from "bun:test";
import { edge, findFormat, formatOf, formatsOf, titleOf, turned, type Screen } from "../src/types/format.ts";
import { fittingFor, fittingToEdit, heightWith } from "../src/ui/fitting.ts";

const screens: Screen[] = ["phone", "tablet", "computer"];
const tablet = formatOf({ screen: "tablet" });

test("each format is as wide and high as its name says, and can be turned", () => {
  for (const screen of screens) {
    for (const format of formatsOf(screen)) {
      const [across, down] = format.name.split(":").map(Number) as [number, number];
      expect(Math.abs(format.width / format.height - across / down)).toBeLessThan(0.01);
      expect(turned(screen, turned(screen, format))).toBe(format);
      expect(turned(screen, format)).toMatchObject({ width: format.height, height: format.width });
    }
  }
});

test("a dashboard begins with the usual format of its screen, and an upright one has the larger number first in its title", () => {
  expect(screens.map((screen) => titleOf(formatOf({ screen })))).toEqual(["19.5:9, upright", "16:10, lying", "16:9, lying"]);
  expect(titleOf(findFormat("tablet", "3:4")!)).toBe("4:3, upright");
});

test("a dashboard fills the width of any screen, and only gets another size", () => {
  expect(fittingFor(tablet, 1920)).toMatchObject({ scale: 1.5, columns: 32, width: 1280, isPlacedAgain: false });
  // The same tablet, held upright.
  expect(fittingFor(tablet, 800)).toMatchObject({ scale: 0.625, columns: 32, isPlacedAgain: false });
});

test("far too small, the cards have their real size and are placed again", () => {
  expect(fittingFor(tablet, 700)).toMatchObject({ scale: 1, columns: 32, width: 700, isPlacedAgain: true, isStacked: false });
  expect(fittingFor(tablet, 390)).toMatchObject({ scale: 1, columns: 16, isStacked: true });
  expect(fittingFor(formatOf({ screen: "phone" }), 390)).toMatchObject({ scale: 1, columns: 16, isPlacedAgain: false, isStacked: false });
});

test("the editor shows all of the first screen, unless it would be too small to read", () => {
  expect(fittingToEdit(tablet, { width: 1280, height: 400 }).scale).toBe(0.6);
  expect(fittingToEdit(tablet, { width: 1280, height: 600 }).scale).toBe(0.75);
  expect(fittingToEdit(tablet, { width: 640, height: 2000 }).scale).toBe(0.5);
});

test("what ends on the first screen does not make it scroll, and what is below has an edge", () => {
  expect(heightWith(100, tablet)).toBe(100 + 2 * edge);
  expect(heightWith(800 - edge, tablet)).toBe(800);
  expect(heightWith(900, tablet)).toBe(900 + 2 * edge);
});
