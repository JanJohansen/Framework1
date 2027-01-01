// @plugins none
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { madeUpView, writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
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

/** It uses something from a file of its own, and shows the devices of Home Assistant too. */
const view = (text: string, colour = "teal") => `<script setup lang="ts">
import { ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { greeting } from "./greeting.ts";
const devices = useF1().subscribe({ type: "device@1" }, ["outputs"]);
const count = ref<number>(0);
const counted = ref("");
const start = async () => (await import("./later.ts")).count((text) => (counted.value = text));
</script>
<template><button class="edited" @click="count++">${text} {{ greeting }} {{ count }} of {{ Object.keys(devices.data).length }}</button><button class="later" @click="start">Start {{ counted }}</button></template>
<style>.edited { color: ${colour}; }</style>
`;
/** A part that is loaded when it is needed, with styles and a thread. */
const laterFiles = {
  "later.ts": 'import "./later.css";\nimport Counter from "./counter.ts?worker";\nexport const count = (done: (text: string) => void) => (new Counter().onmessage = ({ data }) => done(data));\n',
  "later.css": ".later { color: rgb(7, 8, 9); }",
  "counter.ts": 'postMessage("counted");\n',
};
const greeting = (text: string) => `export const greeting = "${text}";\n`;

beforeAll(async () => {
  const plugins = [await writePlugin(folder, "edited", { "View.vue": view("Seen"), "greeting.ts": greeting("devices"), ...laterFiles }), await writePlugin(folder, "other", { "View.vue": madeUpView("Other"), "index.ts": 'import View from "./View.vue";\nexport default { navigation: View, view: View };\n' })];
  home = await startTestHome({ plugins, isDevelopment: true });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 7);
  await page.waitFor(".made-up", "Other 0");
  await page.click("nav a", "edited");
  await page.waitFor(".edited", "Seen devices 0 of 3");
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
  await page.waitFor(".edited", "Changed devices 1 of 3");
  await expectTheRestToBeKept();
});

test("a part that is loaded later brings its styles, and its thread runs", async () => {
  const colour = () => page.evaluate(`getComputedStyle(document.querySelector(".later")).color`);
  expect(await colour()).not.toBe("rgb(7, 8, 9)");
  await page.click(".later");
  await page.waitFor(".later", "Start counted");
  expect(await colour()).toBe("rgb(7, 8, 9)");
  await expectTheRestToBeKept();
});

test("an edit of a style is shown at once", async () => {
  await edit("View.vue", view("Changed", "rgb(1, 2, 3)"));
  await page.waitUntil("the new colour", `getComputedStyle(document.querySelector(".edited")).color === "rgb(1, 2, 3)"`);
  await page.waitFor(".edited", "Changed devices 1 of 3");
  await expectTheRestToBeKept();
});

test("the styles of a plugin reach nothing else while it is edited either", async () => {
  await edit("View.vue", view("Changed", "rgb(1, 2, 3); } button, nav, h1 { outline: 5px solid rgb(4, 5, 6)"));
  const outlined = `[...document.querySelectorAll("*")].filter((element) => getComputedStyle(element).outlineColor === "rgb(4, 5, 6)").map(({ className }) => className)`;
  await page.waitUntil("the careless style", `${outlined}.length > 0`);
  expect(await page.evaluate(outlined)).toEqual(["edited", "later"]);
  await edit("View.vue", view("Changed", "rgb(1, 2, 3)"));
  await page.waitUntil("the careless style to be gone", `${outlined}.length === 0`);
  await expectTheRestToBeKept();
});

test("an edit of code that a component uses is shown at once, and the rest of the page keeps its state", async () => {
  await edit("greeting.ts", greeting("devices"));
  await page.waitFor(".edited", "Changed devices 0 of 3");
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
