// @plugins admin
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdir, rm } from "node:fs/promises";
import { writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// Another theme, logo and screen for approval than those of F1. They are beside the other packages, so that they find the SDK.
const folder = `${import.meta.dir}/../dist/app-look-${crypto.randomUUID()}`;
let home: TestHome;
let waiting: Page;
let page: Page;

const look = `
@font-face { font-family: Made up; src: local("Consolas"); }
:root { --f1-accent: rgb(200, 0, 100); --f1-shade: rgb(1, 2, 3); --f1-radius: 0; }
body { font-family: "Made up"; }
button { background: rgb(0, 80, 0); text-transform: uppercase; }
input:not([type="checkbox"], [type="radio"], [type="range"]) { border-width: 3px; }
`;
const logo = `<script setup lang="ts">
defineProps<{ isNarrow: boolean }>();
</script>
<template><b class="zoo">{{ isNarrow ? "Z" : "The Zoo" }}</b></template>
<style>.zoo { color: rgb(9, 8, 7); }</style>
`;
const welcome = `<script setup lang="ts">
import { onMounted, ref } from "vue";
import type { ApprovalScreen } from "@f1/sdk/vue";
const { enterAdministratorCode } = defineProps<ApprovalScreen>();
const entered = ref("");
const problem = ref("");
const breaks = ref(false);
const send = () => enterAdministratorCode(entered.value).catch((error: Error) => (problem.value = error.message));
</script>
<template>
  <section class="zoo">
    <h1>Welcome to {{ title }}</h1>
    <p>{{ code }}</p>
    <input v-model="entered" aria-label="Key" />
    <button @click="send">Open the gate</button>
    <button @click="breaks = true">Break</button>
    <i v-if="breaks">{{ (undefined as any).gone }}</i>
    <p role="alert">{{ problem }}</p>
  </section>
</template>
<style>.zoo { color: rgb(9, 8, 7); }</style>
`;

beforeAll(async () => {
  await mkdir(folder, { recursive: true });
  await Bun.write(`${folder}/zoo.css`, look);
  const { uiFile } = await writePlugin(folder, "ui", {
    "index.ts": 'import { defineAppUi } from "@f1/sdk/vue";\nimport Logo from "./Logo.vue";\nimport Welcome from "./Welcome.vue";\nexport default defineAppUi({ logo: Logo, approvalScreen: Welcome });\n',
    "Logo.vue": logo,
    "Welcome.vue": welcome,
  });
  home = await startTestHome({ app: { title: "The Zoo", themes: [{ key: "zoo", title: "Zoo", file: `${folder}/zoo.css` }], uiFile } });
  waiting = await home.openPage();
});

afterAll(async () => {
  await home?.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const styleOf = (on: Page, selector: string, name: string): Promise<string> => on.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).getPropertyValue(${JSON.stringify(name)})`);

test("the app has its own screen for approval, with its own look, and F1 checks the code", async () => {
  await waiting.waitFor("h1", "Welcome to The Zoo");
  expect(await waiting.text()).toMatch(/\d{3} \d{3}/);
  expect(await styleOf(waiting, ".zoo", "color")).toBe("rgb(9, 8, 7)");
  expect(await styleOf(waiting, "button", "background-color")).toBe("rgb(0, 80, 0)");
  await waiting.type("input", "XXXX-XXXX");
  await waiting.click("button", "Open the gate");
  await waiting.waitFor("[role=alert]", "code");
});

test("a screen for approval that fails is replaced by that of F1, so that nobody is shut out", async () => {
  await waiting.click("button", "Break");
  await waiting.waitFor("h1", "Waiting for approval");
  expect(waiting.problems.splice(0).join()).toContain("gone");
  await waiting.type("input", await home.createAdministratorCode());
  await waiting.click("button", "Approve");
  await waiting.waitFor("nav a", "Admin");
  page = waiting;
});

test("the theme reaches the main frame and the plugins, before anything is shown", async () => {
  await page.click("nav a", "Admin");
  await page.waitFor("button", "Rename");
  expect(await styleOf(page, "body", "font-family")).toContain("Made up");
  const button = "main .shown button:not(.primary, .quiet, .danger, [role])";
  expect([await styleOf(page, button, "background-color"), await styleOf(page, button, "text-transform"), await styleOf(page, button, "border-radius")]).toEqual(["rgb(0, 80, 0)", "uppercase", "0px"]);
  expect(await styleOf(page, ":root", "--f1-accent")).toBe("rgb(200, 0, 100)");
  // What F1 says more precisely is still there, such as that a button is the most important one.
  await page.evaluate(`document.body.insertAdjacentHTML("beforeend", '<button class="primary" id="made-up">x</button>')`);
  expect(await styleOf(page, "#made-up", "background-color")).toBe("rgb(200, 0, 100)");
  // A browser shows nothing before the styles in the head are there.
  expect(await page.evaluate(`[...document.querySelectorAll("head link[rel=stylesheet]")].at(-1).getAttribute("href")`)).toBe("/themes.css");
});

test("the logo is in the corner, and knows when there is little room", async () => {
  await page.waitFor("header .zoo", "The Zoo");
  expect(await styleOf(page, "header .zoo", "color")).toBe("rgb(9, 8, 7)");
  await page.click("nav .names");
  await page.waitUntil("the short logo", `document.querySelector("header .zoo").textContent === "Z"`);
  await page.click("nav .names");
});

test("a UI of the app that cannot be compiled leaves the page as F1 has it, and says why", async () => {
  await home.restart(() => Bun.write(`${folder}/ui/Logo.vue`, "<template><b></template>").then(() => {}));
  const other = await home.openAsAdministrator();
  await other.waitFor("[role=alert]", "does not look as it should. The UI could not be compiled");
  await other.waitFor("header .brand", "H1");
  expect(await styleOf(other, ":root", "--f1-accent")).toBe("rgb(200, 0, 100)");
});
