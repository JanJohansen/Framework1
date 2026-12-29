import { expect, test } from "bun:test";

const styles = await Bun.file(`${import.meta.dir}/../src/style.css`).text();
/** The colours by their names, in the order light and dark. */
const colours = new Map([...styles.matchAll(/--f1-([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(([, name, light, dark]) => [name!, { light: light!, dark: dark! }]));

/** As WCAG defines it: from 1 for the same colour to 21 for black on white. */
function contrast(first: string, second: string): number {
  const [darker, lighter] = [luminance(first), luminance(second)].sort((a, b) => a - b) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(colour: string): number {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const part = Number.parseInt(colour.slice(start, start + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test("the contrast is measured as others do", () => {
  expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
  // The usual example of the lightest grey that can be read on white.
  expect(contrast("#767676", "#ffffff")).toBeCloseTo(4.54, 2);
});

test("every colour for text can be read on everything that it can lie on, in light and in dark", () => {
  const texts = ["text", "quiet", "accent", "good", "warning", "bad"];
  const pairs = [...["frame", "surface", "raised", "selected"].flatMap((behind) => texts.map((text) => [text, behind])), ["on-accent", "accent"]];
  const tooWeak = pairs.flatMap(([text, behind]) =>
    (["light", "dark"] as const).flatMap((setting) => {
      const measured = contrast(colours.get(text!)![setting], colours.get(behind!)![setting]);
      return measured < 4.5 ? [`${text} on ${behind} in ${setting}: ${measured.toFixed(2)}`] : [];
    }),
  );
  expect(tooWeak).toEqual([]);
});
