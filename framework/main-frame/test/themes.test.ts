// @always It reads the themes of all apps.
import { expect, test } from "bun:test";
import { usualThemes } from "../build/themes.ts";

const folder = `${import.meta.dir}/../../..`;
/** Those of F1 and of the apps in this repo. */
const themes = [...usualThemes.map(({ key, file }) => ({ key, file })), ...[...new Bun.Glob("apps/*/themes/*.css").scanSync(folder)].map((path) => ({ key: path, file: `${folder}/${path}` }))];

/** `#abc` as `#aabbcc`. */
const inFull = (colour: string) => (colour.length === 4 ? `#${[...colour.slice(1)].map((part) => part + part).join("")}` : colour);
const coloursIn = async (file: string) => new Map([...(await Bun.file(file).text()).matchAll(/--f1-([\w-]+): (#[0-9a-f]{6}|#[0-9a-f]{3});/gi)].map(([, name, colour]) => [name!, inFull(colour!)]));
const night = await coloursIn(usualThemes[0]!.file);

/** The colours of a theme by their names, with those of Night where it says nothing. */
async function coloursOf(file: string): Promise<Map<string, string>> {
  const colours = new Map([...night, ...(await coloursIn(file))]);
  // As in the common look, which makes it from the accent.
  colours.set("selected", mixed(colours.get("accent")!, colours.get("surface")!, 0.18));
  return colours;
}

const partsOf = (colour: string) => [1, 3, 5].map((start) => Number.parseInt(colour.slice(start, start + 2), 16));

function mixed(over: string, under: string, share: number): string {
  const below = partsOf(under);
  return `#${partsOf(over).map((part, index) => Math.round(part * share + below[index]! * (1 - share)).toString(16).padStart(2, "0")).join("")}`;
}

/** As WCAG defines it: from 1 for the same colour to 21 for black on white. */
function contrast(first: string, second: string): number {
  const [darker, lighter] = [luminance(first), luminance(second)].sort((a, b) => a - b) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(colour: string): number {
  const [red, green, blue] = partsOf(colour).map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** Where a colour is in the circle, in degrees: 0 is red, 60 yellow and 120 green. */
function hueOf(colour: string): number {
  const [red, green, blue] = partsOf(colour) as [number, number, number];
  const highest = Math.max(red, green, blue);
  const range = highest - Math.min(red, green, blue);
  if (range === 0) return Number.NaN;
  const sixth = highest === red ? ((green - blue) / range + 6) % 6 : highest === green ? (blue - red) / range + 2 : (red - green) / range + 4;
  return sixth * 60;
}

test("the contrast is measured as others do", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  // The usual example of the lightest grey that can be read on white.
  expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
});

for (const { key, file } of themes) {
  test(`in ${key}, every colour for text can be read on everything that it can lie on`, async () => {
    const colours = await coloursOf(file);
    const texts = ["text", "quiet", "accent", "good", "warning", "bad"];
    const pairs = [
      ...["frame", "surface", "card", "raised", "selected"].flatMap((behind) => texts.map((text) => [text, behind])),
      ["on-accent", "accent"],
      ...["good", "warning", "bad"].map((severity) => ["on-severity", severity]),
    ];
    const tooWeak = pairs.flatMap(([text, behind]) => {
      const measured = contrast(colours.get(text!)!, colours.get(behind!)!);
      return measured < 4.5 ? [`${text} on ${behind}: ${measured.toFixed(2)}`] : [];
    });
    expect(tooWeak).toEqual([]);
  });

  test(`in ${key}, good is green, a warning is yellow and bad is red, and the backgrounds become lighter`, async () => {
    const colours = await coloursOf(file);
    const hue = (name: string) => hueOf(colours.get(name)!);
    expect(hue("good")).toBeWithin(75, 171);
    expect(hue("warning")).toBeWithin(30, 66);
    expect(Math.min(hue("bad"), 360 - hue("bad"))).toBeLessThan(20);
    const lights = ["surface", "frame", "card", "raised", "border"].map((name) => luminance(colours.get(name)!));
    expect(lights).toEqual([...lights].sort((first, second) => first - second));
  });
}

test("Night has a value for every variable that another theme changes", async () => {
  const names = (styles: string) => [...styles.matchAll(/(--f1-[\w-]+):/g)].map(([, name]) => name!);
  const known = new Set(names(await Bun.file(usualThemes[0]!.file).text()));
  for (const { file } of themes) expect(names(await Bun.file(file).text()).filter((name) => !known.has(name))).toEqual([]);
});
