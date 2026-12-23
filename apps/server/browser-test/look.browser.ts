import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { writePlugin } from "../test/made-up-plugin.ts";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

/** In this repo, so that the plugins can use the SDK. Git ignores it. */
const folder = `${import.meta.dir}/../dist/look-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;

/** Everything that has the common look, without a class. */
const plain = `<script setup lang="ts">
import { ViewTemplate } from "@f1/sdk/vue";
</script>
<template>
  <ViewTemplate title="Plain">
    <h2>Heading</h2>
    <button class="usual">Button</button> <button class="primary">Primary</button> <button class="quiet">Quiet</button>
    <select><option>Select</option></select>
    <input class="text" type="text" value="Text" />
    <textarea>Longer text</textarea>
    <label><input class="check" type="checkbox" checked /> Checkbox</label>
    <input class="switch" type="checkbox" role="switch" aria-label="Switch" />
    <input class="slider" type="range" aria-label="Slider" />
    <table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Cell</td></tr></tbody></table>
  </ViewTemplate>
</template>
`;

/** Changes one thing with the simplest selector there is, and leaves the common look in another place. */
const different = `<script setup lang="ts">
import { ViewTemplate } from "@f1/sdk/vue";
</script>
<template>
  <ViewTemplate title="Different">
    <button class="changed">Changed</button>
    <div data-own-look><button class="own">Own look</button></div>
  </ViewTemplate>
</template>
<style>button { border-radius: 11px; }</style>
`;

/** Its styles are for everything on the page, as far as it knows. */
const careless = `<script setup lang="ts">
import { ViewTemplate } from "@f1/sdk/vue";
</script>
<template>
  <ViewTemplate title="Careless"><button class="own">Careless</button><p class="moving">Moving</p></ViewTemplate>
</template>
<style>
* { letter-spacing: 3px; }
:root, body, main, nav, header, footer, a, h1, h2, div, span, button { background: rgb(1, 2, 3); }
.usual { display: none; }
.moving { animation: careless-move 1s infinite; }
@keyframes careless-move { from { opacity: 0.5; } }
</style>
`;

beforeAll(async () => {
  const views = { plain, different, careless };
  const plugins = await Promise.all(Object.entries(views).map(([name, view]) => writePlugin(folder, name, { "View.vue": view })));
  home = await startTestHome({ plugins });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 4);
});

afterAll(async () => {
  try {
    await home?.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

const style = (selector: string, property: string): Promise<string> => page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(property)}]`);
const colourOf = (name: string): Promise<string> =>
  page.evaluate(`(() => { const probe = document.body.appendChild(document.createElement("i")); probe.style.color = "var(--f1-${name})"; const { color } = getComputedStyle(probe); probe.remove(); return color; })()`);

/** The text on the page with too little contrast, with everything that is behind it and how much of it can be seen through. */
const unreadable = (): Promise<string[]> =>
  page.evaluate(`(() => {
    const parse = (colour) => { const [red, green, blue, alpha = 1] = colour.match(/[\\d.]+/g).map(Number); return { parts: [red, green, blue], alpha }; };
    const mix = (over, under, alpha) => over.map((part, index) => part * alpha + under[index] * (1 - alpha));
    const luminance = (parts) => parts.map((part) => part / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)).reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index], 0);
    const behind = (element) => {
      if (!element) return [255, 255, 255];
      const { parts, alpha } = parse(getComputedStyle(element).backgroundColor);
      return alpha === 1 ? parts : mix(parts, behind(element.parentElement), alpha);
    };
    const seen = [...document.body.querySelectorAll("*")].filter((element) => element.checkVisibility() && !element.disabled && [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim()));
    return seen.flatMap((element) => {
      const back = behind(element);
      let alpha = parse(getComputedStyle(element).color).alpha;
      for (let around = element; around; around = around.parentElement) alpha *= Number(getComputedStyle(around).opacity);
      const [darker, lighter] = [luminance(back), luminance(mix(parse(getComputedStyle(element).color).parts, back, alpha))].sort((a, b) => a - b);
      const contrast = (lighter + 0.05) / (darker + 0.05);
      return contrast < 4.5 ? [element.textContent.trim().slice(0, 30) + ": " + contrast.toFixed(2)] : [];
    });
  })()`);

test("plain elements get the common look without a class", async () => {
  await page.click("nav a", "plain");
  await page.waitFor("button.usual");
  expect(await style("button.usual", "borderRadius")).toBe("6px");
  expect(await style("button.usual", "borderTopColor")).toBe(await colourOf("border"));
  for (const field of ["select", ".text", "textarea"]) {
    expect(await style(field, "borderRadius")).toBe("6px");
    expect(await style(field, "color")).toBe(await colourOf("text"));
    expect(await style(field, "fontFamily")).toBe(await style("body", "fontFamily"));
  }
  expect(await style(".switch", "appearance")).toBe("none");
  expect(await style(".slider", "accentColor")).toBe(await colourOf("accent"));
  expect(await style("table", "borderCollapse")).toBe("collapse");
});

test("a switch and a checkbox show what they are, and are used with the mouse and the keyboard", async () => {
  const thumb = () => page.evaluate(`getComputedStyle(document.querySelector(".switch"), "::after").left`);
  const isOn = () => page.evaluate(`document.querySelector(".switch").checked`);
  const off = await thumb();
  await page.click(".switch");
  expect(await isOn()).toBe(true);
  await page.waitUntil("the thumb to move", `getComputedStyle(document.querySelector(".switch"), "::after").left !== ${JSON.stringify(off)}`);
  await page.press("Space");
  expect(await isOn()).toBe(false);
  await page.click(".check");
  expect(await page.evaluate(`document.querySelector(".check").checked`)).toBe(false);
});

test("the styles of a plugin win over the common look, and it can leave it", async () => {
  await page.click("nav a", "different");
  await page.waitFor("button.changed");
  expect(await style("button.changed", "borderRadius")).toBe("11px");
  // The rest is still the common look.
  expect(await style("button.changed", "borderTopColor")).toBe(await colourOf("border"));
  const untouched = await page.evaluate(`(() => { const frame = document.body.appendChild(document.createElement("iframe")); const button = frame.contentDocument.body.appendChild(document.createElement("button")); const { borderTopStyle, paddingLeft } = frame.contentWindow.getComputedStyle(button); frame.remove(); return { borderTopStyle, paddingLeft }; })()`);
  expect({ borderTopStyle: await style("button.own", "borderTopStyle"), paddingLeft: await style("button.own", "paddingLeft") }).toEqual(untouched);
});

test("careless styles in one plugin reach neither another plugin nor the frame", async () => {
  await page.click("nav a", "careless");
  await page.waitFor("button.own", "Careless");
  // They work in its own place.
  expect(await style("button.own", "backgroundColor")).toBe("rgb(1, 2, 3)");
  expect(await style("button.own", "letterSpacing")).toBe("3px");
  expect(await page.evaluate(`document.querySelector(".moving").getAnimations().length`)).toBe(1);
  // The place itself belongs to the frame.
  expect(await style("main .content", "backgroundColor")).not.toBe("rgb(1, 2, 3)");
  const reached = () => page.evaluate(`[...document.querySelectorAll("*")].filter((element) => !element.closest("main .content") && (getComputedStyle(element).backgroundColor === "rgb(1, 2, 3)" || getComputedStyle(element).letterSpacing === "3px")).map(({ outerHTML }) => outerHTML.slice(0, 100))`);
  expect(await reached()).toEqual([]);
  await page.click("nav a", "plain");
  await page.waitFor("button.usual");
  expect(await style("button.usual", "backgroundColor")).not.toBe("rgb(1, 2, 3)");
  expect(await reached()).toEqual([]);
});

test("the user chooses dark, light or as the device, and the browser remembers it", async () => {
  const scheme = () => page.evaluate("getComputedStyle(document.documentElement).colorScheme");
  const surface = () => style("main", "backgroundColor");
  await page.imitateDevice("light");
  expect(await scheme()).toBe("dark");
  expect(await surface()).toBe("rgb(15, 17, 21)");
  expect(await unreadable()).toEqual([]);

  await page.click("header button", "Colours");
  await page.click("label", "Light");
  expect(await surface()).toBe("rgb(232, 235, 240)");
  expect(await unreadable()).toEqual([]);
  await page.reload();
  await page.waitFor("button.usual");
  expect(await surface()).toBe("rgb(232, 235, 240)");

  await page.click("header button", "Colours");
  await page.click("label", "As the device");
  await page.imitateDevice("dark");
  expect(await surface()).toBe("rgb(15, 17, 21)");
  await page.imitateDevice("light");
  expect(await surface()).toBe("rgb(232, 235, 240)");
  await page.click("label", "Dark");
  expect(await surface()).toBe("rgb(15, 17, 21)");
  await page.press("Escape");
  await page.waitUntilGone("label", "Light");
});

test("on a phone, everything that can be touched is large enough for a finger", async () => {
  await page.resize(390, 760);
  const small = await page.evaluate(`[...document.querySelectorAll("button, select, input, textarea, nav a")].filter((element) => element.checkVisibility()).map((element) => ({ element: element.className || element.tagName, ...element.getBoundingClientRect().toJSON() })).filter(({ width, height }) => width < 44 || height < 44).map(({ element, width, height }) => element + " " + width + "x" + height)`);
  expect(small).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  await page.resize(1280, 760);
});
