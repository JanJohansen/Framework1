// @plugins admin, dashboard, explorer, flow, history, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, rm } from "node:fs/promises";
import { writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// A main frame that has only what a main frame must have. It is beside the other packages, so that it finds the SDK.
const folder = `${import.meta.dir}/../dist/app-frame-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;
/** In bytes. */
let free = 50e9;

const frame = `<script setup lang="ts">
import { appFrom } from "@f1/sdk";
import { NavigationTemplate, PluginPart, provideTemplateInside, StatusTemplate, ToolTemplate, useF1, usePage, ViewTemplate } from "@f1/sdk/vue";
import Entry from "./Entry.vue";
import Status from "./Status.vue";
import Tool from "./Tool.vue";
import View from "./View.vue";
const page = usePage();
const app = appFrom(useF1());
provideTemplateInside(NavigationTemplate, Entry);
provideTemplateInside(ViewTemplate, View);
provideTemplateInside(StatusTemplate, Status);
provideTemplateInside(ToolTemplate, Tool);
const having = (part: "navigation" | "status" | "tool") => page.plugins.filter(({ parts }) => parts.includes(part));
</script>
<template>
  <h1>{{ app.title }}</h1>
  <ul class="menu"><PluginPart v-for="{ name } in having('navigation')" :key="name" :plugin="name" part="navigation" /></ul>
  <PluginPart v-for="{ name } in having('tool')" :key="name" :plugin="name" part="tool" />
  <PluginPart v-if="page.address" :key="page.address.plugin" :plugin="page.address.plugin" part="view" />
  <p v-else class="welcome">Choose something, there are {{ page.notifications.current.length }} notifications</p>
  <address><PluginPart v-for="{ name } in having('status')" :key="name" :plugin="name" part="status" /></address>
</template>
<style>.menu { background: rgb(1, 2, 3); }</style>
`;
const files = {
  "index.ts": 'import { defineAppUi } from "@f1/sdk/vue";\nimport Frame from "./Frame.vue";\nexport default defineAppUi({ mainFrame: Frame });\n',
  "Frame.vue": frame,
  "Entry.vue": `<script setup lang="ts">
import { TemplateSlot, usePage, useTemplateUser } from "@f1/sdk/vue";
defineProps<{ title: string }>();
const plugin = useTemplateUser();
const { addressOf } = usePage();
</script>
<template><li class="entry"><a :href="addressOf(plugin)">{{ title }}</a> <TemplateSlot as="b" :content="$slots.badge" /></li></template>
<style>.entry { color: rgb(4, 5, 6); }</style>
`,
  "View.vue": `<script setup lang="ts">
import { TemplateSlot } from "@f1/sdk/vue";
defineProps<{ title: string }>();
</script>
<template><section class="view" :aria-label="title">
  <TemplateSlot v-for="name in ['toolbar', 'left', 'default', 'right', 'footer'] as const" :key="name" as="div" :class="name" :content="$slots[name]" />
</section></template>
`,
  "Status.vue": `<script setup lang="ts">
import { TemplateSlot } from "@f1/sdk/vue";
</script>
<template><TemplateSlot as="span" :content="$slots.default" /></template>
`,
  "Tool.vue": `<script setup lang="ts">
import { ref } from "vue";
import { TemplateSlot } from "@f1/sdk/vue";
defineProps<{ title: string }>();
const isOpen = ref(false);
</script>
<template><button class="tool" @click="isOpen = !isOpen">{{ title }}</button><TemplateSlot v-if="isOpen" as="div" class="tool-window" :content="$slots.default" :data="{ close: () => (isOpen = false) }" /></template>
`,
};

/**
 * Takes the problems of a page that are on purpose, when all of them have come. Each page loads the plugin `failing`, which can be later than what the test
 * looks at. What is left is found when everything is stopped.
 */
async function takeProblems(page: Page, ...others: string[]) {
  const isThere = (text: string) => page.problems.some((problem) => problem.includes(text));
  while (!["definePluginUi", ...others].every(isThere)) await Bun.sleep(5);
  page.problems.splice(0);
}

beforeAll(async () => {
  await mkdir(folder, { recursive: true });
  const { uiFile } = await writePlugin(folder, "ui", files);
  const failing = await writePlugin(folder, "failing", { "index.ts": "export const nothing = 1;" });
  home = await startTestHome({ app: { title: "The Zoo", uiFile }, plugins: [failing], disk: { freeBytes: async () => free, beforeSaving() {} } });
  page = await home.openPage();
  await page.type("input", await home.createAdministratorCode());
  await page.click("button", "Approve");
});

afterAll(async () => {
  await home?.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

test("the main frame of the app has an entry for each plugin with a view, and decides what is shown at first", async () => {
  await page.waitFor("p.welcome", "Choose something, there are 0 notifications");
  await page.waitFor("h1", "The Zoo");
  for (const title of ["Admin", "Dashboards", "Explorer", "Flows", "History"]) await page.waitFor(".entry a", title);
  expect(await page.evaluate("document.querySelector('header .brand')")).toBeNull();
});

test("its styles count in what it has around the parts of the plugins too", async () => {
  expect(await page.evaluate("getComputedStyle(document.querySelector('.menu')).backgroundColor")).toBe("rgb(1, 2, 3)");
  expect(await page.evaluate("getComputedStyle(document.querySelector('.entry')).color")).toBe("rgb(4, 5, 6)");
});

test("the views of the generic plugins work in it, with their panels, their part of the address, and links to each other", async () => {
  await page.click(".entry a", "Explorer");
  await page.type(".view .left input", "Reading lamp");
  await page.click(".view .left button", "Reading lamp");
  await page.waitFor(".view .default h2, .view .default h3, .view .right h2, .view .default", "Reading lamp");
  expect(await page.evaluate("location.hash")).toContain("reading-lamp");
  await page.click(".entry a", "Admin");
  await page.waitFor(".view h2", "Clients");
  await page.waitFor(".view [role=switch]", "");
});

test("a tool is shown, and leads to the view of another plugin", async () => {
  await page.click("button.tool", "Search objects");
  await page.type(".tool-window input", "Reading lamp");
  await page.click(".tool-window a, .tool-window button, .tool-window [role=option]", "Reading lamp");
  await page.waitFor(".view", "Reading lamp");
});

test("the header about a full disk is above it", async () => {
  free = 0;
  await page.waitFor(".disk-full", "The disk is full");
  expect(await page.evaluate("document.querySelector('.disk-full').getBoundingClientRect().bottom <= document.querySelector('h1').getBoundingClientRect().top")).toBe(true);
  free = 50e9;
  await page.waitUntilGone(".disk-full");
});

test("a plugin that could not be loaded has an entry that leads to the reason", async () => {
  await page.waitFor(".entry .severity-sign[data-severity=alarm]");
  await page.click(".entry a", "failing");
  await page.waitFor("[role=alert]", "failing does not work as it should");
  await takeProblems(page);
});

test("a main frame that cannot be shown is replaced by that of F1, which says why", async () => {
  await home.restart(() => Bun.write(`${folder}/ui/Frame.vue`, "<script setup>\nthrow new Error('No lions today');\n</script>\n<template><b /></template>\n").then(() => {}));
  const other = await home.openAsAdministrator();
  await other.waitFor("main [role=alert]", "The Zoo does not look as it should. Its main frame could not be shown. No lions today");
  await other.waitFor("nav a", "Admin");
  await takeProblems(other, "No lions today");
});

test("one that fails later says so on the page, and what is there stays", async () => {
  const broken = files["Frame.vue"].replace("</h1>", "</h1><button @click=\"fail\">Fail</button>").replace("const page = usePage();", "const page = usePage();\nconst fail = () => { throw new Error('Closed for today'); };");
  await home.restart(() => Bun.write(`${folder}/ui/Frame.vue`, broken).then(() => {}));
  const other = await home.openPage();
  await other.type("input", await home.createAdministratorCode());
  await other.click("button", "Approve");
  await other.click("button", "Fail");
  await other.waitFor("[role=alert]", "The main frame of The Zoo does not work as it should");
  await other.waitFor(".entry a", "Admin");
  await takeProblems(other, "Closed for today");
});
