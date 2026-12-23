import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { madeUpView, writePlugin } from "../test/made-up-plugin.ts";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "./usable.ts";

/** In this repo, so that the plugins can use the SDK. Git ignores it. */
const folder = `${import.meta.dir}/../dist/always-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;

/** Has no view, and is always there. */
const clock = {
  "index.ts": 'import Status from "./Status.vue";\nimport Tool from "./Tool.vue";\nexport default { status: Status, tool: Tool };\n',
  "Status.vue": '<script setup lang="ts">\nimport { StatusTemplate } from "@f1/sdk/vue";\n</script>\n<template><StatusTemplate>Half past nine</StatusTemplate></template>\n',
  "Tool.vue": `<script setup lang="ts">
import { ToolTemplate } from "@f1/sdk/vue";
</script>
<template>
  <ToolTemplate title="Alarm">
    <template #icon>A</template>
    <template #default="{ close }"><p class="alarm">Wake me</p><button @click="close">Done</button></template>
  </ToolTemplate>
</template>
<style>p { color: rgb(1, 2, 3); }</style>
`,
};

/** Has a view that works. The rest fails, at once or when it is used. */
const clumsy = {
  "index.ts": 'import Status from "./Status.vue";\nimport Tool from "./Tool.vue";\nimport View from "./View.vue";\nexport default { status: Status, tool: Tool, view: View };\n',
  "Status.vue": '<script setup lang="ts">\nthrow new Error("No status today");\n</script>\n<template>Never seen</template>\n',
  "Tool.vue": `<script setup lang="ts">
import { ToolTemplate } from "@f1/sdk/vue";
function fail() {
  throw new Error("The tool broke");
}
</script>
<template><ToolTemplate title="Hammer"><button @click="fail">Hit</button></ToolTemplate></template>
`,
  "View.vue": madeUpView("Still here"),
};

beforeAll(async () => {
  home = await startTestHome({ plugins: [await writePlugin(folder, "clock", clock), await writePlugin(folder, "clumsy", clumsy)] });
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

test("the status and the icon of a plugin are there whichever view is open, also without a view of its own", async () => {
  for (const view of ["Lamps", "clumsy"]) {
    await page.click("nav a", view);
    await page.waitFor("footer", "Half past nine");
    await page.waitFor("header button", "Alarm");
  }
  // The plugins by their titles, and what belongs to the frame at the end.
  expect(await page.evaluate(`[...document.querySelectorAll("header .tools button")].map(({ ariaLabel }) => ariaLabel)`)).toEqual(["Alarm", "Hammer", "Search objects", "Lamps that are on", "Colours"]);
});

test("the small window is closed by its content, with Escape and by a click outside it", async () => {
  const open = async () => {
    await page.click("header button", "Alarm");
    await page.waitFor(".alarm", "Wake me");
  };
  await open();
  // Its styles work there too.
  expect(await page.evaluate(`getComputedStyle(document.querySelector(".alarm")).color`)).toBe("rgb(1, 2, 3)");
  await page.click("button", "Done");
  await page.waitUntilGone(".alarm");
  await open();
  await page.press("Escape");
  await page.waitUntilGone(".alarm");
  await open();
  await page.click("header h1");
  await page.waitUntilGone(".alarm");
});

test("the footer says how many lamps are on", async () => {
  await page.waitFor("footer", "1 lamp on");
  home.homeAssistant.change("light.reading_lamp", { state: "on", changed: Date.now() / 1000 });
  await page.waitFor("footer", "2 lamps on");
});

test("the icon of the lamps lists those that are on, with a switch each", async () => {
  await page.click("nav a", "Lamps");
  await page.click("header button", "Lamps that are on");
  const names = () => page.evaluate(`[...document.querySelectorAll("[popover] li")].map((lamp) => lamp.innerText.trim())`);
  await page.waitFor("[popover] li", "Reading lamp");
  expect(await names()).toEqual(["Ceiling", "Reading lamp"]);
  home.homeAssistant.failWith("Too hot");
  await page.click("[popover] [role=switch]", "Ceiling");
  await page.waitFor("[popover] li", "Too hot");
  home.homeAssistant.failWith(undefined);
  await page.click("[popover] [role=switch]", "Ceiling");
  await page.waitUntilGone("[popover] li", "Ceiling");
  await page.waitFor("footer", "1 lamp on");
  await page.click("[popover] [role=switch]", "Reading lamp");
  await page.waitFor("[popover]", "No lamps are on");
  await page.waitFor("footer", "No lamps on");
  expect(await findUnreadable(page)).toEqual([]);
  await page.press("Escape");
  await page.waitUntilGone("[popover]", "No lamps are on");
});

test("a status or a tool that fails says so in its own place, and the rest goes on", async () => {
  await page.click("nav a", "clumsy");
  await page.waitFor("footer", "clumsy !");
  expect(await page.evaluate(`[...document.querySelectorAll("footer [title]")].map(({ title }) => title)`)).toEqual(["No status today"]);
  await page.click("header button", "Hammer");
  await page.click("[popover] button", "Hit");
  await page.click("header button", "clumsy does not work");
  await page.waitFor("[popover]", "The tool broke");
  await page.press("Escape");
  await page.waitFor(".made-up", "Still here");
  await page.waitFor("footer", "Half past nine");
  const problems = page.problems.splice(0).join("\n");
  for (const text of ["No status today", "The tool broke"]) expect(problems).toContain(text);
});

test("there is room for it all on a phone", async () => {
  await page.resize(390, 760);
  await page.click("header button", "Lamps that are on");
  await page.waitFor("[popover]", "No lamps are on");
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});
