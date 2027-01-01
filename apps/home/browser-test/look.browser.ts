// @plugins none
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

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
    <button class="usual">Button</button> <button class="primary">Primary</button> <button class="quiet">Quiet</button> <button class="danger">Danger</button>
    <section class="card"><h2 class="card-heading">In a card</h2>Content</section>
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
import { ref } from "vue";
import { ChoiceControl, ColorControl, SliderControl, SwitchControl, TabsControl, ValueControl, ViewTemplate } from "@f1/sdk/vue";
const tab = ref("one");
const tabs = [{ value: "one", name: "First" }, { value: "two", name: "Second" }];
const values = ref<{ isOn?: boolean; level: number; mode?: string; color?: { red: number; green: number; blue: number }; text: unknown }>({ level: 20, text: "" });
const choices = [{ value: "eco", name: "Low" }, { value: "comfort" }];
</script>
<template>
  <ViewTemplate title="Careless">
    <button class="own">Careless</button><p class="moving">Moving</p>
    <section style="position: relative">
      <SwitchControl v-model="values.isOn" label="Pump" />
      <SliderControl v-model="values.level" label="Level" :min="0" :max="100" unit="%" />
      <ChoiceControl v-model="values.mode" label="Mode" :choices="choices" />
      <ColorControl v-model="values.color" label="Glow" />
      <ValueControl v-model="values.text" label="Note" value-type="string@1" />
    </section>
    <TabsControl v-model="tab" label="Parts" :tabs="tabs"><p class="shown">{{ tab }}</p></TabsControl>
    <output>{{ JSON.stringify(values) }}</output>
  </ViewTemplate>
</template>
<style>
* { letter-spacing: 3px; }
:root, body, main, nav, header, footer, a, h1, h2, div, span, button, input, select, details, summary { background: rgb(1, 2, 3); }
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
  await waitForEntries(page, 9);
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

test("plain elements get the common look without a class", async () => {
  await page.click("nav a", "plain");
  await page.waitFor("button.usual");
  expect(await style("button.usual", "borderRadius")).toBe("8px");
  // A button is filled and a field is a hole with an edge, so that nobody takes one for the other.
  expect(await style("button.usual", "backgroundColor")).toBe(await colourOf("raised"));
  expect(await style("button.usual", "borderTopColor")).toBe("rgba(0, 0, 0, 0)");
  expect(await style("button.danger", "color")).toBe(await colourOf("bad"));
  expect(await style(".card", "backgroundColor")).toBe(await colourOf("card"));
  for (const field of ["select", ".text", "textarea"]) {
    expect(await style(field, "backgroundColor")).toBe(await colourOf("surface"));
    expect(await style(field, "borderTopColor")).toBe(await colourOf("border"));
  }
  for (const field of ["select", ".text", "textarea"]) {
    expect(await style(field, "borderRadius")).toBe("8px");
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
  expect(await style("button.changed", "backgroundColor")).toBe(await colourOf("raised"));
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

test("any plugin can use the controls of the common look, and its styles do not change them", async () => {
  await page.click("nav a", "careless");
  await page.click("[role=switch][aria-label=Pump]");
  await page.waitFor("[role=switch][aria-checked=true]");
  await page.click("[type=range][aria-label=Level]");
  await page.choose("select[aria-label=Mode]", "Low");
  await page.type("input[aria-label=Note]", "Hi");
  await page.click("section summary");
  await page.click("section details button[aria-label=Red]");
  await page.waitFor("output", '"text":"Hi"');
  expect(JSON.parse(await page.evaluate(`document.querySelector("output").textContent`))).toEqual({ isOn: true, level: 50, mode: "eco", color: { red: 255, green: 59, blue: 48 }, text: "Hi" });
  expect(await page.evaluate(`document.querySelectorAll("section [data-frame]").length`)).toBe(5);
  expect(await page.evaluate(`[...document.querySelectorAll("section [data-frame], section [data-frame] *")].filter((element) => getComputedStyle(element).backgroundColor === "rgb(1, 2, 3)").map(({ outerHTML }) => outerHTML.slice(0, 100))`)).toEqual([]);
  await page.click("nav a", "plain");
  await page.waitFor("button.usual");
});

test("a number is typed at a slider after a click on its number, a double click on the slider or Enter, and becomes one that the slider can have", async () => {
  await page.click("nav a", "careless");
  const slider = "[type=range][aria-label=Level]";
  const field = "input[type=number][aria-label=Level]";
  const isSetTo = (level: number) => page.waitFor("output", `"level":${level},`);
  await page.click(".slider .value");
  await page.waitFor(field);
  await page.insert("37");
  // Nothing is set before the user is done.
  await page.waitFor("output", '"level":20,');
  await page.press("Enter");
  await isSetTo(37);
  await page.waitUntilGone(field);
  expect(await page.evaluate("document.activeElement.type")).toBe("range");
  await page.press("Enter");
  await page.waitFor(field);
  await page.insert("250");
  await page.press("Tab");
  await isSetTo(100);
  await page.waitUntilGone(field);
  await page.doubleClick(slider);
  await isSetTo(50);
  await page.insert("12.4");
  await page.press("Enter");
  await isSetTo(12);
  await page.press("Enter");
  await page.waitFor(field);
  await page.insert("70");
  await page.press("Escape");
  await page.waitUntilGone(field);
  await page.press("Enter");
  await page.waitFor(field);
  await page.press("Delete");
  await page.press("Enter");
  await page.waitUntilGone(field);
  await isSetTo(12);
  await page.click("nav a", "plain");
  await page.waitFor("button.usual");
});

test("tabs are chosen with the mouse and the arrow keys", async () => {
  await page.click("nav a", "careless");
  await page.waitFor('[role=tablist][aria-label=Parts] [aria-selected=true]', "First");
  await page.click("[role=tab]", "Second");
  await page.waitFor("[role=tabpanel][aria-label=Second] .shown", "two");
  await page.press("ArrowRight");
  await page.waitFor("[role=tabpanel][aria-label=First] .shown", "one");
  expect(await page.evaluate("document.activeElement.textContent")).toBe("First");
  await page.click("nav a", "plain");
  await page.waitFor("button.usual");
});

test("the user chooses a theme, the whole page follows at once, and the browser remembers it", async () => {
  const surface = () => style("main", "backgroundColor");
  const night = await surface();
  expect(await page.evaluate("document.documentElement.dataset.theme")).toBe("night");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("header button", "Theme");
  for (const theme of ["Lagoon", "Violet"]) {
    await page.click("label", theme);
    expect(await surface()).not.toBe(night);
    await page.standStill();
    expect(await findUnreadable(page)).toEqual([]);
  }
  expect(await style("button.usual", "borderRadius")).toBe("16px");
  await page.reload();
  await page.waitFor("button.usual");
  // It is there from the first moment, also before the page is connected.
  expect(await page.evaluate("document.documentElement.dataset.theme")).toBe("violet");
  expect(await style("button.usual", "borderRadius")).toBe("16px");

  await page.click("header button", "Theme");
  await page.click("label", "Night");
  expect(await surface()).toBe(night);
  await page.press("Escape");
  await page.waitUntilGone("label", "Night");
});

test("on a phone, everything that can be touched is large enough for a finger", async () => {
  await page.resize(390, 760);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  await page.resize(1280, 760);
});
