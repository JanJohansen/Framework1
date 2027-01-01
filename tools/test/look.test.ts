// @always It reads the styles of the whole repo.
import { expect, test } from "bun:test";
import { resolve } from "node:path";

/**
 * A theme can only change what is a variable, so no component writes a size of text, a corner, a space or a colour itself. See docs/design/look.md#the-scales.
 */
const root = resolve(import.meta.dir, "../..");
const files = ["framework", "plugins", "apps"].flatMap((folder) => [...new Bun.Glob("**/src/**/*.{vue,css}").scanSync(`${root}/${folder}`)].map((path) => `${folder}/${path.replaceAll("\\", "/")}`)).filter((path) => !/(^|\/)(node_modules|dist|data)\//.test(path));

/** What is drawn in a system of coordinates of its own, or measured from the place that it has. */
const drawn = [
  "framework/main-frame/src/controls/DrawingArea.vue",
  "framework/main-frame/src/controls/DrawingLine.vue",
  "framework/main-frame/src/controls/SliderControl.vue",
  "plugins/audio/src/ui/OverviewPart.vue",
  "plugins/dashboard/src/ui/BoardGrid.vue",
  "plugins/dashboard/src/ui/GaugeDrawing.vue",
  "plugins/explorer/src/ui/ArchitectureView.vue",
  "plugins/flow/src/ui/FlowNode.vue",
  "plugins/flow/src/ui/NodeContent.vue",
  "plugins/flow/src/ui/looks/",
  "plugins/plugin-template/src/ui/TankPanel.vue",
];
/** A control for colours shows the colours themselves. */
const ofColours = ["framework/main-frame/src/controls/ColorControl.vue"];

const isIn = (list: readonly string[], file: string) => list.some((each) => file.startsWith(each));

/** The styles of a file, without comments. */
const stylesOf = (file: string, text: string) => (file.endsWith(".css") ? [text] : [...text.matchAll(/<style[^>]*>([^]*?)<\/style>/g)].map(([, styles]) => styles!)).join("\n").replace(/\/\*[^]*?\*\//g, "");

/** Everything of this sort that is written in the styles of a component, such as `font-size: 0.8rem`. */
async function find(property: RegExp, isWrong: (value: string) => boolean, exceptions: readonly string[]): Promise<string[]> {
  const found = await Promise.all(
    files.filter((file) => !isIn(exceptions, file)).map(async (file) => {
      const styles = stylesOf(file, await Bun.file(`${root}/${file}`).text());
      return [...styles.matchAll(/(?<![\w-])([a-z-]+):\s*([^;{}]+);/g)].filter(([, name, value]) => property.test(name!) && isWrong(value!)).map(([declaration]) => `${file}: ${declaration}`);
    }),
  );
  return found.flat();
}

/** Sizes that follow what is around them are allowed, such as `0.8em`, and so are lines of up to 4 pixels. */
const hasSize = (value: string) => [...value.matchAll(/(\d*\.?\d+)(rem|px)\b/g)].some(([, size, unit]) => Number(size) > (unit === "px" ? 4 : 0));

test("sizes of text, corners and spaces are variables of the common look", async () => {
  expect(await find(/^(font|font-size|border(-(top|bottom)-(left|right))?-radius|(row-|column-)?gap|padding.*|margin.*)$/, hasSize, drawn)).toEqual([]);
});

test("colours and fonts are variables of the common look", async () => {
  // White and black that are laid over a colour with a part of them are not a colour of the page.
  expect(await find(/./, (value) => /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|light-dark\(/i.test(value), ofColours)).toEqual([]);
  expect(await find(/^font(-family)?$/, (value) => /monospace|sans-serif|system-ui/.test(value), [])).toEqual([]);
});

test("nothing uses a variable that the common look does not have", async () => {
  const themes = await Bun.file(`${root}/framework/main-frame/themes/night.css`).text();
  const known = new Set([...themes.matchAll(/(--f1-[\w-]+):/g)].map(([, name]) => name!));
  // What the common look makes itself, and what a component can say to the control that it uses.
  for (const name of ["--f1-selected", "--f1-switch-text", "--f1-slider-number", "--f1-slider-columns", "--f1-control-fill"]) known.add(name);
  const used = await Promise.all(files.map(async (file) => [...(await Bun.file(`${root}/${file}`).text()).matchAll(/var\((--f1-[\w-]+)(?=[,)])/g)].filter(([, name]) => !known.has(name!)).map(([, name]) => `${file}: ${name}`)));
  expect(used.flat()).toEqual([]);
});
