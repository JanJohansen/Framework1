import { expect, test } from "bun:test";
import { edge, findAspectRatio, aspectRatioOf, aspectRatiosOf, titleOf, turned, type Screen } from "../src/types/aspect-ratio.ts";
import { fittingFor, fittingToEdit, heightWith } from "../src/ui/fitting.ts";

const screens: Screen[] = ["phone", "tablet", "computer"];
const tablet = aspectRatioOf({ screen: "tablet" });

test("each aspect ratio is as wide and high as its name says, and can be turned", () => {
  for (const screen of screens) {
    for (const aspectRatio of aspectRatiosOf(screen)) {
      const [across, down] = aspectRatio.name.split(":").map(Number) as [number, number];
      expect(Math.abs(aspectRatio.width / aspectRatio.height - across / down)).toBeLessThan(0.01);
      expect(turned(screen, turned(screen, aspectRatio))).toBe(aspectRatio);
      expect(turned(screen, aspectRatio)).toMatchObject({ width: aspectRatio.height, height: aspectRatio.width });
    }
  }
});

test("a dashboard begins with the usual aspect ratio of its screen, and a portrait one has the larger number first in its title", () => {
  expect(screens.map((screen) => titleOf(aspectRatioOf({ screen })))).toEqual(["19.5:9, portrait", "16:10, landscape", "16:9, landscape"]);
  expect(titleOf(findAspectRatio("tablet", "3:4")!)).toBe("4:3, portrait");
});

test("a dashboard fills the width of any screen, and only gets another size", () => {
  expect(fittingFor(tablet, 1920)).toMatchObject({ scale: 1.5, columns: 32, width: 1280, isPlacedAgain: false });
  // The same tablet, held portrait.
  expect(fittingFor(tablet, 800)).toMatchObject({ scale: 0.625, columns: 32, isPlacedAgain: false });
});

test("far too small, the cards have their real size and are placed again", () => {
  expect(fittingFor(tablet, 700)).toMatchObject({ scale: 1, columns: 32, width: 700, isPlacedAgain: true, isStacked: false });
  expect(fittingFor(tablet, 390)).toMatchObject({ scale: 1, columns: 16, isStacked: true });
  expect(fittingFor(aspectRatioOf({ screen: "phone" }), 390)).toMatchObject({ scale: 1, columns: 16, isPlacedAgain: false, isStacked: false });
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
