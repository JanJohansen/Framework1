// @plugins explorer
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import type { Client } from "@f1/sdk";
import { writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

/** In this repo, so that the plugins can use the SDK. Git ignores it. */
const folder = `${import.meta.dir}/../dist/frame-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;
let administrator: Client;
/** How many views need the output that the view of the plugin "zoo" subscribes to. */
let needed = 0;

/** Its title is not in the order of its name, so that it can be seen what the entries are sorted by. */
const zoo = {
  "index.ts": 'import Navigation from "./Navigation.vue";\nimport View from "./View.vue";\nexport default { navigation: Navigation, view: View };\n',
  "Navigation.vue": '<script setup lang="ts">\nimport { NavigationTemplate } from "@f1/sdk/vue";\n</script>\n<template><NavigationTemplate title="Animals"><template #badge>3</template></NavigationTemplate></template>\n',
  "View.vue": `<script setup lang="ts">
import { useF1, useViewPath, ViewTemplate } from "@f1/sdk/vue";
const { path } = defineProps<{ path?: string }>();
const changePath = useViewPath();
const food = useF1().subscribe("test-administrator/zoo:outputs.food.value");
</script>
<template>
  <ViewTemplate title="All animals">
    <p class="path">Path: {{ path ?? "none" }}, food: {{ food.data }}</p>
    <button @click="changePath('hall/cage 1%')">Cage</button>
    <button @click="changePath()">All</button>
  </ViewTemplate>
</template>
`,
};
/** The simplest entry point that is at the bottom. */
const atBottom = { "index.ts": 'import View from "./View.vue";\nexport default { view: View, isAtBottom: true };\n' };

beforeAll(async () => {
  home = await startTestHome({ plugins: [await writePlugin(folder, "zoo", zoo), await writePlugin(folder, "attic", atBottom), await writePlugin(folder, "music")] });
  administrator = await home.connectAdministrator();
  administrator.announce("zoo", {
    type: ["zoo@1"],
    outputs: { food: { value: "hay", onDemand: true } },
    whileNeeded: { food: () => (needed++, () => void needed--) },
  });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 9);
});

afterAll(async () => {
  try {
    administrator?.close();
    await home?.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

const hash = () => page.evaluate("location.hash");
const names = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll("nav a .name")].map((name) => name.textContent)`);
const heading = () => page.evaluate(`document.querySelector("header h1").textContent`);
/** The place of an element on the screen. */
const boxOf = (selector: string): Promise<{ x: number; y: number; width: number; height: number }> => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect().toJSON()`);
const focused = () => page.evaluate(`document.activeElement.textContent.trim() || document.activeElement.ariaLabel`);

test("the entries are sorted by title, those that ask for it are at the bottom, and the first is shown", async () => {
  await page.waitFor("header h1", "All animals");
  expect(await names()).toEqual(["Animals", "Dashboards", "Flows", "History", "music", "Notifications", "Admin", "attic", "Explorer"]);
  expect(await hash()).toBe("#/zoo");
  expect(await page.evaluate(`document.querySelector("nav [aria-current=page] .name").textContent`)).toBe("Animals");
  expect(await page.evaluate("document.title")).toBe("All animals – Home 1");
  await page.waitFor("nav a .badge", "3");
  const [music, attic] = [await boxOf('nav a[href="#/music"]'), await boxOf('nav a[href="#/attic"]')];
  expect(attic.y).toBeGreaterThan(music.y + music.height + 100);
});

test("the user chooses a view, and one that is closed is removed and ends its subscriptions", async () => {
  await page.waitFor(".path", "food: hay");
  expect(needed).toBe(1);
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Reading lamp");
  expect(await hash()).toBe("#/explorer");
  expect(await heading()).toBe("Explorer");
  expect(await page.text()).not.toContain("Path:");
  while (needed > 0) await Bun.sleep(5);
});

test("a view has a part of the web address, and the back button works", async () => {
  await page.click("nav a", "Animals");
  await page.waitFor(".path", "Path: none");
  await page.click("button", "Cage");
  await page.waitFor(".path", "Path: hall/cage 1%");
  expect(await hash()).toBe("#/zoo/hall/cage%201%25");
  await page.goBack();
  await page.waitFor(".path", "Path: none");
  await page.goBack();
  await page.waitFor("header h1", "Explorer");
  // A link from somewhere else leads to the same.
  await page.goTo(`${home.address}/#/zoo/hall/cage%201%25`);
  await page.waitFor(".path", "Path: hall/cage 1%");
  await page.reload();
  await page.waitFor(".path", "Path: hall/cage 1%");
  await page.click("button", "All");
  await page.waitFor(".path", "Path: none");
  expect(await hash()).toBe("#/zoo");
});

test("an address that leads to a disabled plugin says so, and shows the view when it returns", async () => {
  await page.click("nav a", "music");
  await page.waitFor(".made-up", "Hello 0");
  await administrator.call("plugin/music:calls.setDisabled", { value: true });
  await page.waitFor("main", "There is no view called “music”");
  expect(await names()).toEqual(["Animals", "Dashboards", "Flows", "History", "Notifications", "Admin", "attic", "Explorer"]);
  await administrator.call("plugin/music:calls.setDisabled", { value: false });
  await page.waitFor(".made-up", "Hello 0");
});

test("an address that leads to a plugin that is not installed opens the view that was open last", async () => {
  await page.click("nav a", "music");
  await page.waitFor(".made-up", "Hello 0");
  await page.evaluate(`void (location.hash = "#/nowhere/at/all")`);
  await page.waitUntil("another address", `location.hash === "#/music"`);
  await page.waitFor(".made-up", "Hello 0");
});

test("the browser remembers the last view and whether the names are shown", async () => {
  const wide = await boxOf("nav");
  await page.click("nav button");
  await page.waitUntil("a narrower navigation", `document.querySelector("nav").getBoundingClientRect().width < ${wide.width - 20}`);
  // A screen reader still reads them, but nobody sees them.
  expect((await boxOf("nav a .name")).width).toBeLessThanOrEqual(1);
  expect(await names()).toEqual(["Animals", "Dashboards", "Flows", "History", "music", "Notifications", "Admin", "attic", "Explorer"]);
  await page.goTo("about:blank");
  await page.goTo(home.address);
  await waitForEntries(page, 9);
  await page.waitFor(".made-up", "Hello 0");
  expect(await hash()).toBe("#/music");
  expect((await boxOf("nav")).width).toBeLessThan(wide.width - 20);
  await page.click("nav button");
  await page.waitUntil("the names", `document.querySelector("nav").getBoundingClientRect().width === ${wide.width}`);
});

test("everything in the frame can be reached and used with the keyboard", async () => {
  // The first press then leads to the first thing on the page.
  await page.goTo("about:blank");
  await page.goTo(home.address);
  await waitForEntries(page, 9);
  const reached: string[] = [];
  for (let presses = 0; presses < 13; presses++) {
    await page.press("Tab");
    reached.push(await focused());
  }
  expect(reached).toEqual(["Search objects", "Theme", "Hide the menus of the browser", expect.stringContaining("Animals"), expect.stringContaining("Dashboards"), expect.stringContaining("Flows"), expect.stringContaining("History"), expect.stringContaining("music"), expect.stringContaining("Notifications"), expect.stringContaining("Admin"), expect.stringContaining("attic"), expect.stringContaining("Explorer"), "Show the names"]);
  expect(await page.evaluate("getComputedStyle(document.activeElement).outlineStyle")).toBe("solid");
  await page.press("Enter");
  await page.waitFor("nav button[aria-pressed=false]");
  await page.press("Enter");
  await page.waitFor("nav button[aria-pressed=true]");
  await page.evaluate(`document.querySelector("nav a").focus()`);
  await page.press("Enter");
  await page.waitFor("header h1", "All animals");
});

test("on a narrow screen, the navigation is at the bottom with its names, and nothing is outside the screen. The footer has nothing to say, and the bell is in the top bar", async () => {
  await page.click("nav button");
  await page.resize(390, 760);
  const [navigation, view, bell, top] = [await boxOf("nav"), await boxOf("main"), await boxOf(".bell > button"), await boxOf("header")];
  expect(await page.evaluate(`document.querySelector(".frame > footer").checkVisibility()`)).toBe(false);
  expect(navigation.y).toBeGreaterThanOrEqual(view.y + view.height);
  expect(bell.y + bell.height).toBeLessThanOrEqual(top.y + top.height);
  expect(navigation.y + navigation.height).toBeLessThanOrEqual(760);
  expect(navigation.width).toBe(390);
  expect((await boxOf("nav a .name")).width).toBeGreaterThan(20);
  expect((await boxOf("nav a")).height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Reading lamp");
  // The buttons of the frame are beside the title, also where there is one for a panel.
  const [title, last] = [await boxOf("header h1"), await boxOf(".bell > button")];
  expect(last.y).toBeLessThan(title.y + title.height);
  // The checkbox is beside its text, and not as wide as the panel.
  expect(await page.evaluate(`document.querySelector(".list .system input").offsetWidth`)).toBeLessThan(60);
  expect(await page.evaluate(`(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)(document.querySelector(".list .system"))`)).toBe(0);
  await page.resize(1280, 760);
  await page.click("nav button");
});

test("the last button in the top bar hides the menus of the browser, and brings them back", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll(".frame > header button")].filter((button) => button.offsetWidth > 0).at(-1).title`)).toBe("Hide the menus of the browser");
  await page.click(".frame > header button", "Hide the menus of the browser");
  await page.waitUntil("the page to fill the screen", "document.fullscreenElement === document.documentElement");
  await page.click(".frame > header button", "Show the menus of the browser");
  await page.waitUntil("the browser to be back", "document.fullscreenElement === null");
  // It can also end without the button.
  await page.click(".frame > header button", "Hide the menus of the browser");
  await page.waitFor(".frame > header button", "Show the menus of the browser");
  await page.evaluate("document.exitFullscreen()");
  await page.waitFor(".frame > header button", "Hide the menus of the browser");
});

test("the button is not there in a browser that cannot hide its menus", async () => {
  const phone = await home.openPage();
  await phone.prepare(`Object.defineProperty(document, "fullscreenEnabled", { value: false })`);
  await phone.reload();
  await phone.type("input", await home.createAdministratorCode());
  await phone.click("button", "Approve");
  await waitForEntries(phone, 9);
  expect(await phone.evaluate(`document.querySelector("header button[title*='menus of the browser']") === null`)).toBe(true);
});

test("the browser offers to install F1 as an app, with its name and icon", async () => {
  expect(await page.findInstallProblems()).toEqual([]);
  const app = await page.evaluate(`fetch(document.querySelector("link[rel=manifest]").href).then((answer) => answer.json())`);
  expect(app).toMatchObject({ name: "Home 1", short_name: "H1", display: "standalone" });
  const wrong = await page.evaluate(`Promise.all(${JSON.stringify(app.icons)}.map(async ({ src, sizes }) => {
    const icon = new Image();
    icon.src = src;
    await icon.decode();
    return sizes === "any" || icon.width + "x" + icon.height === sizes ? [] : [src];
  })).then((found) => found.flat())`);
  expect(wrong).toEqual([]);
});

test("the footer tells whether the page is connected", async () => {
  await page.waitFor("footer [role=status]", "Connected");
  await home.restart(() => page.waitFor("footer [role=status]", "No connection. Trying again"));
  await page.waitFor("footer [role=status]", "Connected");
});

test("everything works in a browser that refuses to save, until the page is closed", async () => {
  const strict = await home.openPage();
  await strict.prepare(`Object.defineProperty(window, "localStorage", { get() { throw new DOMException("Denied", "SecurityError"); } })`);
  await strict.reload();
  await strict.waitFor("h1", "Waiting for approval");
  await strict.type("input", await home.createAdministratorCode());
  await strict.click("button", "Approve");
  await waitForEntries(strict, 9);
  await strict.click("nav a", "Explorer");
  await strict.waitFor(".objects", "Reading lamp");
  await strict.click("nav button");
  await strict.waitFor("nav button[aria-pressed=false]");
});
