import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { madeUpView, writePlugin } from "../test/made-up-plugin.ts";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

/** In this repo, where the plugins are that Vite serves. Git ignores it. */
const folder = `${import.meta.dir}/../dist/editing-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;

/** Saves a file as a person would, who does not do it twice within milliseconds. Vite can overlook the second time then. */
async function edit(path: string, content: string) {
  await Bun.sleep(200);
  await Bun.write(`${folder}/edited/${path}`, content);
}

/** It uses something from a file of its own, and shows what the lamps plugin shows too. */
const view = (text: string, colour = "teal") => `<script setup lang="ts">
import { ref } from "vue";
import { light } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { greeting } from "./greeting.ts";
const lamps = useF1().subscribe({ type: light }, ["outputs.on"]);
const count = ref<number>(0);
</script>
<template><button class="edited" @click="count++">${text} {{ greeting }} {{ count }} of {{ Object.keys(lamps.data).length }}</button></template>
<style>.edited { color: ${colour}; }</style>
`;
const greeting = (text: string) => `export const greeting = "${text}";\n`;

beforeAll(async () => {
  const plugins = [await writePlugin(folder, "edited", { "View.vue": view("Seen"), "greeting.ts": greeting("lamps") }), await writePlugin(folder, "other", { "View.vue": madeUpView("Other"), "index.ts": 'import View from "./View.vue";\nexport default { navigation: View, view: View };\n' })];
  home = await startTestHome({ plugins, isDevelopment: true });
  page = await home.openAsAdministrator();
  // The fourth one is only a button, which its plugin has put there itself.
  await waitForEntries(page, 4);
  await page.waitFor(".made-up", "Other 0");
  await page.click("nav a", "edited");
  await page.waitFor(".edited", "Seen lamps 0 of 2");
  // A page that is loaded again loses this, and starts counting from 0.
  await page.evaluate("void (window.isTheSame = true)");
  await page.click(".edited");
  await page.click(".made-up", "Other 0");
  await page.waitFor(".made-up", "Other 1");
});

afterAll(async () => {
  try {
    await home?.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

/** That only what was edited has changed. The other plugin is in the navigation, so it is on the page at the same time. */
async function expectTheRestToBeKept() {
  await page.waitFor(".made-up", "Other 1");
  expect(await page.evaluate("window.isTheSame")).toBe(true);
}

test("an edit of a Vue template is shown at once, and even the component keeps its state", async () => {
  await edit("View.vue", view("Changed"));
  await page.waitFor(".edited", "Changed lamps 1 of 2");
  await expectTheRestToBeKept();
});

test("an edit of a style is shown at once", async () => {
  await edit("View.vue", view("Changed", "rgb(1, 2, 3)"));
  await page.waitUntil("the new colour", `getComputedStyle(document.querySelector(".edited")).color === "rgb(1, 2, 3)"`);
  await page.waitFor(".edited", "Changed lamps 1 of 2");
  await expectTheRestToBeKept();
});

test("the styles of a plugin reach nothing else while it is edited either", async () => {
  await edit("View.vue", view("Changed", "rgb(1, 2, 3); } button, nav, h1 { outline: 5px solid rgb(4, 5, 6)"));
  const outlined = `[...document.querySelectorAll("*")].filter((element) => getComputedStyle(element).outlineColor === "rgb(4, 5, 6)").map(({ className }) => className)`;
  await page.waitUntil("the careless style", `${outlined}.length > 0`);
  expect(await page.evaluate(outlined)).toEqual(["edited"]);
  await edit("View.vue", view("Changed", "rgb(1, 2, 3)"));
  await page.waitUntil("the careless style to be gone", `${outlined}.length === 0`);
  await expectTheRestToBeKept();
});

test("an edit of code that a component uses is shown at once, and the rest of the page keeps its state", async () => {
  await edit("greeting.ts", greeting("lights"));
  await page.waitFor(".edited", "Changed lights 0 of 2");
  await expectTheRestToBeKept();
});

test("there is one copy of Vue, and one connection for all plugins", async () => {
  const loaded: string[] = await page.evaluate(`performance.getEntriesByType("resource").map(({ name }) => new URL(name).pathname)`);
  expect(loaded.filter((path) => /\/vue[^/]*\.js$|\/@?vue\//.test(path))).toEqual([expect.stringMatching(/\/vue\.js$/)]);
  const administrator = await home.connectAdministrator();
  const client = await page.evaluate(`localStorage.getItem("f1.name")`);
  expect(await administrator.get(`client/${client}:outputs.connections.value`)).toBe(1);
  administrator.close();
});
