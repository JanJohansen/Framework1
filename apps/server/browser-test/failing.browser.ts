import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { madeUpView, writePlugin } from "../test/made-up-plugin.ts";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

let folder: string;
let home: TestHome;
let page: Page;

/** Fails each time it is clicked, but can still be drawn. */
const clumsy = `<script setup lang="ts">
function fail() {
  throw new Error("The click went wrong");
}
</script>
<template><button class="clumsy" @click="fail">Clumsy</button></template>
`;

beforeAll(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-failing-`);
  const plugins = [
    await writePlugin(folder, "not-loaded", { "index.ts": 'throw new Error("No luck today");\n' }),
    await writePlugin(folder, "not-drawn", { "View.vue": '<script setup lang="ts">\nthrow new Error("Out of paint");\n</script>\n<template><p>Never seen</p></template>\n' }),
    await writePlugin(folder, "clumsy", { "View.vue": clumsy }),
    await writePlugin(folder, "greeting", { "View.vue": madeUpView("Hello") }),
  ];
  home = await startTestHome({ plugins });
  page = await home.openAsAdministrator();
  await page.waitFor("section li", "Reading lamp");
});

afterAll(async () => {
  try {
    await home?.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

/** What the page has written in the console since the last time, which would otherwise make the test fail at the end. */
const takeProblems = () => page.problems.splice(0).join("\n");

test("a plugin that cannot be loaded or drawn says so in its own place", async () => {
  await page.waitFor("[role=alert]", "No luck today");
  await page.waitFor("[role=alert]", "Out of paint");
  const texts: string[] = await page.evaluate(`[...document.querySelectorAll("[role=alert]")].map((alert) => alert.innerText)`);
  expect(texts.sort()).toEqual([expect.stringMatching(/not-drawn[^]*Out of paint/), expect.stringMatching(/not-loaded[^]*No luck today/)]);
  expect(await page.text()).not.toContain("Never seen");
  const problems = takeProblems();
  for (const text of ["No luck today", "Out of paint"]) expect(problems).toContain(text);
});

test("the rest of the page works", async () => {
  await page.click("button", "Turn on Reading lamp");
  await page.waitFor("li.on", "Reading lamp");
  await page.click(".made-up", "Hello 0");
  await page.waitFor(".made-up", "Hello 1");
});

test("a click that fails is told too, and what the plugin shows stays", async () => {
  await page.click(".clumsy");
  await page.waitFor("[role=alert]", "The click went wrong");
  await page.waitFor(".clumsy", "Clumsy");
  expect(takeProblems()).toContain("The click went wrong");
});

test("a page that is open keeps the UI it has when there is a new version, and says that a reload gives it", async () => {
  // One that did not work has nothing to keep.
  await home.restart(async () => {
    await writePlugin(folder, "greeting", { "View.vue": madeUpView("Goodbye") });
    await writePlugin(folder, "not-loaded", { "View.vue": madeUpView("At last") });
  });
  await page.waitFor("[role=status]", "There is a new version of greeting");
  await page.waitFor(".made-up", "Hello 1");
  await page.waitFor(".made-up", "At last 0");
  await page.waitUntilGone("[role=alert]", "No luck today");
  await page.reload();
  await page.waitFor(".made-up", "Goodbye 0");
  expect(await page.text()).not.toContain("There is a new version");
  expect(takeProblems()).toContain("Out of paint");
});
