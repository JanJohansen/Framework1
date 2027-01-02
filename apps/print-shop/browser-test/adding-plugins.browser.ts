// @plugins admin, audio, speech, video, model-providers, orchestrator, pi, simple-harness
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rename } from "node:fs/promises";
import { findTooSmall, findUnreadable, startTestApp, waitForEntries, type Page, type TestApp } from "@f1/browser-test";
import { madeUpView, writePlugin } from "@f1/server/testing";
import printShop from "../src/app.ts";

// An administrator adds a plugin that somebody else has made, and removes it.
let shop: TestApp;
let page: Page;

beforeAll(async () => {
  // With the generic plugins that it leaves out. Only those for agents, which are made for other apps, are left at first.
  shop = await startTestApp({ app: { ...printShop, approvedPlugins: [...printShop.approvedPlugins!, "audio", "speech", "video", "model-providers"] } });
  page = await shop.openAsAdministrator();
  await waitForEntries(page, 9);
  await page.click("nav a", "Admin");
  await page.waitFor("h3", "Available");
});

afterAll(() => shop?.stop());

const folder = () => `${shop.dataFolder}/plugins`;
const describe = (about: object) => JSON.stringify({ name: "stock", title: "Stock of paper", description: "How much is left", version: "1.0.0", f1: 1, ui: "index.ts", instances: "several", ...about });
/** Uses the SDK, which its own folder does not have. */
const view = (text: string) => madeUpView(text).replace('from "vue";', 'from "vue";\nimport { ViewTemplate } from "@f1/sdk/vue";').replace(/<template>(.*)<\/template>/, '<template><ViewTemplate title="Stock">$1</ViewTemplate></template>');

test("a plugin that is put in the folder is found with a click, and one that is for another app cannot be added", async () => {
  await page.waitFor(".available li", 'It is made for "orchestrator" and "home"');
  expect(await page.evaluate(`document.querySelectorAll(".available li button").length`)).toBe(0);
  await page.click("button", "Scan again");
  await page.waitFor(".available [role=status]", "Nothing new was found");
  await writePlugin(folder(), "stock", { "f1-plugin.json": describe({}), "View.vue": view("Sheets") });
  await writePlugin(folder(), "lamps", { "f1-plugin.json": JSON.stringify({ name: "lamps", title: "Lamps", version: "1.0.0", f1: 1, ui: "index.ts", apps: ["farm"] }) });
  await page.click("button", "Scan again");
  await page.waitFor(".available li", "Stock of paper");
  await page.waitFor(".available [role=status]", "Found Lamps and Stock of paper");
  await page.waitFor(".available li", 'It is made for "farm"');
  expect(await page.evaluate(`[...document.querySelectorAll(".available li button")].map(({ ariaLabel }) => ariaLabel)`)).toEqual(["Add Stock of paper"]);
  expect(await findUnreadable(page)).toEqual([]);
});

test("Admin says what a plugin can do before it is added, and its UI is then on the page at once", async () => {
  await page.click('[aria-label="Add Stock of paper"]');
  await page.waitFor("dialog", "A plugin can do whatever The Print Shop itself can do");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("dialog button", "Cancel");
  await page.waitUntilGone("dialog");
  await page.click('[aria-label="Add Stock of paper"]');
  await page.click("dialog button.primary", "Add");
  await page.waitFor("tbody tr", "How much is left");
  await page.waitUntilGone(".available li", "Stock of paper");
  await page.click("nav a", "Stock of paper");
  await page.waitFor("main", "Sheets 0");
  await page.click("nav a", "Admin");
});

test("two instances share the UI, which stays as long as one of them is enabled", async () => {
  const entries = () => page.evaluate(`[...document.querySelectorAll("nav a")].filter(({ textContent }) => textContent.includes("Stock of paper")).length`);
  await page.click('[aria-label="Add another Stock of paper"]');
  await page.type("dialog label input", "Cellar");
  await page.click("dialog button.primary", "Add");
  await page.waitFor("tbody tr", "stock-cellar");
  expect(await entries()).toBe(1);
  await page.click("main [role=switch]", "Stock of paper is enabled");
  await page.waitFor('.health[aria-label="Stock of paper: is disabled"]');
  expect(await entries()).toBe(1);
  await page.click("main [role=switch]", "Cellar is enabled");
  await page.waitUntilGone("nav a .name", "Stock of paper");
  await page.click("main [role=switch]", "Stock of paper is enabled");
  await page.waitFor("nav a", "Stock of paper");
  await page.click('[aria-label="Remove Cellar"]');
  await page.click("dialog button.danger", "Remove");
  await page.waitUntilGone("tbody tr", "Cellar");
});

test("a plugin whose folder is gone is shown as missing, and is back with the folder", async () => {
  await rename(`${folder()}/stock`, `${shop.dataFolder}/away`);
  await page.click("button", "Scan again");
  await page.waitFor("tbody tr", "Its folder is gone");
  await page.waitFor(".available [role=status]", "The folder of Stock of paper is gone");
  await page.waitFor('.health[aria-label="Stock of paper: is missing"]');
  await page.waitUntilGone("nav a .name", "Stock of paper");
  expect(await findUnreadable(page)).toEqual([]);
  await rename(`${shop.dataFolder}/away`, `${folder()}/stock`);
  await page.click("button", "Scan again");
  await page.waitFor("nav a", "Stock of paper");
  await page.waitUntilGone("tbody tr", "Its folder is gone");
});

test("a plugin is removed after a question, and can be added again", async () => {
  expect(await page.evaluate(`document.querySelector('[aria-label="Remove Admin"]')`)).toBeNull();
  await page.click('[aria-label="Remove Stock of paper"]');
  await page.waitFor("dialog", "What it has saved is kept");
  await page.click("dialog label", "Delete also what it has saved");
  await page.waitFor("dialog", "This cannot be undone");
  await page.resize(390, 844);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("dialog button.danger", "Remove");
  await page.waitUntilGone("dialog");
  await page.waitUntilGone("tbody tr", "Stock of paper");
  await page.waitFor('[aria-label="Add Stock of paper"]');
  await page.standStill();
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate(`(() => { const { scrollWidth, clientWidth } = document.querySelector("main .content"); return scrollWidth - clientWidth; })()`)).toBe(0);
});
