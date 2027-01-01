// @plugins none
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

/** In this repo, so that the plugins can use the SDK. Git ignores it. */
const folder = `${import.meta.dir}/../dist/panels-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;

/** The user decides about the left panel, and the view about the right one, which it fills only when something has been chosen. */
const atlas = `<script setup lang="ts">
import { ref } from "vue";
import { ViewTemplate } from "@f1/sdk/vue";
const chosen = ref<string>();
const rightOpen = ref(false);
function choose(name: string) {
  chosen.value = name;
  rightOpen.value = true;
}
</script>
<template>
  <ViewTemplate v-model:right-open="rightOpen" title="Atlas" left-title="Countries" :right-title="chosen" :right-shows="chosen">
    <template #left><p>All countries</p></template>
    <template #toolbar><button @click="chosen = undefined">Forget</button></template>
    <button @click="choose('Norway')">Norway</button>
    <button @click="chosen = 'Peru'">Peru</button>
    <button @click="chosen = 'Chile'">Chile</button>
    <template v-if="chosen" #right><p>About {{ chosen }}</p></template>
    <template #footer>5 countries</template>
  </ViewTemplate>
</template>
`;

/** Has the right panel filled with nothing at first, and leaves everything else out. */
const bare = `<script setup lang="ts">
import { ref } from "vue";
import { ViewTemplate } from "@f1/sdk/vue";
const hasDetails = ref(false);
</script>
<template>
  <ViewTemplate title="Bare" edge-to-edge right-title="Details">
    <button class="corner" @click="hasDetails = !hasDetails">Details</button>
    <template #right><p v-if="hasDetails">Some details</p></template>
  </ViewTemplate>
</template>
`;

beforeAll(async () => {
  home = await startTestHome({ plugins: [await writePlugin(folder, "atlas", { "View.vue": atlas }), await writePlugin(folder, "bare", { "View.vue": bare })] });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 8);
  await page.click("nav a", "atlas");
  await page.waitFor("main", "Norway");
});

afterAll(async () => {
  try {
    await home?.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

const panelButtons = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll("button")].filter((button) => !button.closest("aside")).map(({ ariaLabel }) => ariaLabel).filter((label) => label?.includes("panel")).sort((first, second) => Number(second.includes("left")) - Number(first.includes("left")))`);
const boxOf = (selector: string): Promise<{ x: number; y: number; width: number; height: number }> => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`);
const widthOf = async (selector: string) => Math.round((await boxOf(selector)).width);
const left = "aside.left";
const right = "aside.right";
const leftEdge = "[role=separator][aria-label='Width of the left panel']";
const rightEdge = "[role=separator][aria-label='Width of the right panel']";

test("a view fills the left panel, the toolbar and a part of the footer", async () => {
  await page.waitFor(left, "All countries");
  await page.waitFor(`${left} header`, "Countries");
  await page.waitFor("body > #app header button", "Forget");
  await page.waitFor("footer", "5 countries");
});

test("a panel and its button exist while the slot is filled, and the view can open the panel itself", async () => {
  expect(await panelButtons()).toEqual(["Hide the left panel"]);
  await page.click("main button", "Norway");
  await page.waitFor(right, "About Norway");
  expect(await panelButtons()).toEqual(["Hide the left panel", "Hide the right panel"]);
  await page.click("main button", "Hide the right panel");
  await page.waitUntilGone(right);
  expect(await panelButtons()).toEqual(["Hide the left panel", "Show the right panel"]);
  // Also if the user has collapsed it.
  await page.click("main button", "Norway");
  await page.waitFor(right, "About Norway");
  await page.click("header button", "Forget");
  await page.waitUntilGone(right);
  expect(await panelButtons()).toEqual(["Hide the left panel"]);
});

test("the title and the toolbar stay where they are when a panel is hidden or shown", async () => {
  const places = async () => [await boxOf("header h1"), await boxOf("header .toolbar")].map(({ x, y }) => [x, y]);
  const before = await places();
  await page.click("button", "Hide the left panel");
  await page.waitUntilGone(left);
  expect(await places()).toEqual(before);
  // The button is at the edge of the view, where the panel was.
  expect((await boxOf("button[aria-label='Show the left panel']")).x).toBe((await boxOf("main")).x);
  expect(await page.evaluate("document.activeElement.ariaLabel")).toBe("Show the left panel");
  await page.click("button", "Show the left panel");
  await page.waitFor(left);
  expect(await places()).toEqual(before);
});

test("the button for the right panel is at its edge too, and beside the scroll bar of the content", async () => {
  await page.click("main button", "Norway");
  await page.waitFor(right);
  const [button, panel] = [await boxOf("button[aria-label='Hide the right panel']"), await boxOf(right)];
  expect(Math.abs(button.x + button.width - panel.x)).toBeLessThanOrEqual(1);
  await page.click("button", "Hide the right panel");
  await page.waitUntilGone(right);
  const main = await boxOf("main");
  const place = () => boxOf("button[aria-label='Show the right panel']").then(({ x, width }) => x + width);
  expect(await place()).toBe(main.x + main.width);
  // Nothing of it is outside, which would give the page a scroll bar.
  expect(await page.evaluate(`(() => { const found = []; for (let each = document.querySelector("main .view"); each; each = each.parentElement) if (each.scrollWidth > each.clientWidth) found.push(each.className || each.tagName); return found; })()`)).toEqual([]);
  expect(await page.evaluate("document.activeElement.ariaLabel")).toBe("Show the right panel");
  await page.evaluate(`document.querySelector("main .content").insertAdjacentHTML("beforeend", '<div id="high" style="height: 3000px"></div>')`);
  await page.waitUntil("room for the scroll bar", `(() => { const content = document.querySelector("main .content"), bar = content.offsetWidth - content.clientWidth; return Math.abs(content.getBoundingClientRect().right - bar - document.querySelector("button[aria-label='Show the right panel']").getBoundingClientRect().right) < 1; })()`);
  await page.evaluate(`document.querySelector("#high").remove()`);
  await page.click("header button", "Forget");
});

test("the button of a hidden panel lights up for a while when the panel has got something else to show", async () => {
  const lit = () => page.evaluate(`document.querySelector("button[aria-label$='the right panel']")?.classList.value.includes("lit")`);
  await page.click("main button", "Norway");
  await page.waitFor(right);
  // Not while it is open, since the content is seen.
  await page.click("main button", "Peru");
  await page.waitFor(right, "About Peru");
  expect(await lit()).toBe(false);
  await page.click("button", "Hide the right panel");
  await page.waitUntilGone(right);
  expect(await lit()).toBe(false);
  await page.click("main button", "Chile");
  await page.waitUntil("the button to light up", `document.querySelector("button[aria-label='Show the right panel']").getAnimations().length > 0`);
  // Once more for something else, from the beginning.
  const began = "document.querySelector(\"button[aria-label='Show the right panel']\").getAnimations()[0]";
  await page.evaluate(`void (window.lighting = ${began})`);
  await page.click("main button", "Peru");
  await page.waitUntil("it to begin again", `${began} !== undefined && ${began} !== window.lighting`);
  await page.evaluate(`${began}.finish()`);
  await page.waitUntil("the button to be as before", `!document.querySelector("button[aria-label='Show the right panel']").classList.value.includes("lit")`);
  await page.click("header button", "Forget");
});

test("the user resizes a panel with the mouse, within limits, and gets the usual size with a double click", async () => {
  const usual = await widthOf(left);
  await page.drag(leftEdge, 100);
  expect(await widthOf(left)).toBe(usual + 100);
  await page.drag(leftEdge, 900);
  expect(await widthOf(left)).toBe(640);
  await page.doubleClick(leftEdge);
  expect(await widthOf(left)).toBe(usual);
  await page.click("main button", "Norway");
  await page.waitFor(right);
  const usualRight = await widthOf(right);
  await page.drag(rightEdge, -60);
  expect(await widthOf(right)).toBe(usualRight + 60);
  // Dragged so far that nothing would be left.
  await page.drag(leftEdge, -usual);
  await page.waitUntilGone(left);
  await page.click("button", "Show the left panel");
  await page.waitFor(left);
  expect(await widthOf(left)).toBe(usual);
});

test("the user resizes and collapses a panel with the keyboard", async () => {
  const before = await widthOf(left);
  await page.evaluate(`document.querySelector("${leftEdge}").focus()`);
  await page.press("ArrowRight");
  await page.press("ArrowRight");
  expect(await widthOf(left)).toBe(before + 40);
  expect(await page.evaluate("document.activeElement.ariaValueNow")).toBe(String(before + 40));
  await page.press("ArrowLeft");
  expect(await widthOf(left)).toBe(before + 20);
  await page.press("Enter");
  await page.waitUntilGone(left);
  // The keyboard is where the panel can be opened again.
  expect(await page.evaluate("document.activeElement.ariaLabel")).toBe("Show the left panel");
  await page.press("Enter");
  await page.waitFor(left);
  expect(await widthOf(left)).toBe(before + 20);
});

test("a view without panels has no buttons for them, and can use all of the space", async () => {
  await page.click("nav a", "bare");
  await page.waitFor(".corner");
  expect(await panelButtons()).toEqual([]);
  const [corner, view] = [await boxOf(".corner"), await boxOf("main")];
  expect([corner.x, corner.y]).toEqual([view.x, view.y]);
  expect(await page.text()).not.toContain("5 countries");
  expect(await page.text()).not.toContain("Forget");
  await page.click(".corner");
  await page.waitFor(right, "Some details");
  expect(await panelButtons()).toEqual(["Hide the right panel"]);
  await page.click(".corner");
  await page.waitUntilGone(right);
  expect(await panelButtons()).toEqual([]);
});

test("the browser remembers the size of each panel and whether it is open, for each view", async () => {
  await page.click(".corner");
  await page.waitFor(right, "Some details");
  const usual = await widthOf(right);
  await page.click("main button", "Hide the right panel");
  await page.click("nav a", "atlas");
  await page.waitFor(left);
  const [leftWidth, others] = [await widthOf(left), 60];
  await page.click("main button", "Norway");
  await page.waitFor(right);
  expect(await widthOf(right)).toBe(usual + others);
  await page.click("button", "Hide the left panel");
  await page.reload();
  await page.waitFor("main", "Norway");
  expect(await panelButtons()).toEqual(["Show the left panel"]);
  await page.click("button", "Show the left panel");
  await page.waitFor(left);
  expect(await widthOf(left)).toBe(leftWidth);
  await page.click("nav a", "bare");
  await page.click(".corner");
  await page.waitFor("main button", "Show the right panel");
});

test("on a narrow screen, a panel covers the view, and the toolbar has a line of its own", async () => {
  await page.click("nav a", "atlas");
  await page.waitFor(left);
  await page.resize(390, 760);
  // It would otherwise be the first that the user sees, instead of the view.
  await page.waitUntilGone(left);
  const [title, toolbar] = [await boxOf("header h1"), await boxOf("header .toolbar")];
  expect(toolbar.y).toBeGreaterThanOrEqual(title.y + title.height);
  await page.click("button", "Show the left panel");
  await page.waitFor(left);
  expect(await boxOf(left)).toEqual(await boxOf("main"));
  await page.click(`${left} button`, "Hide the left panel");
  await page.waitUntilGone(left);
  await page.click("main button", "Norway");
  await page.waitFor(right, "About Norway");
  expect(await boxOf(right)).toEqual(await boxOf("main"));
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  // Only one can cover the view.
  await page.click("button", "Show the left panel");
  await page.waitFor(left);
  await page.waitUntilGone(right);
  await page.click(`${left} button`, "Hide the left panel");
  // Nothing of this counts on a wide screen, where the panel was open.
  await page.resize(1280, 760);
  await page.waitFor(left);
});
