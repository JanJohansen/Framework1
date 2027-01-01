// @plugins admin
import { afterAll, beforeAll, test } from "bun:test";
import { startTestApp, waitForEntries, type Page, type TestApp } from "@f1/browser-test";
import { madeUpView, writePlugin } from "@f1/server/testing";
import printShop from "../src/app.ts";

// The same with the page that `bun run dev` serves, where nothing is compiled beforehand.
let shop: TestApp;
let page: Page;

beforeAll(async () => {
  shop = await startTestApp({ app: printShop, isDevelopment: true });
  page = await shop.openAsAdministrator();
  await waitForEntries(page, 6);
});

afterAll(() => shop?.stop());

test("a plugin that is added while the page is being edited gets the SDKs, and shows edits at once", async () => {
  const view = (text: string) => madeUpView(text).replace('from "vue";', 'from "vue";\nimport { momentText } from "@f1/sdk";\nmomentText(0);');
  const write = (text: string) => writePlugin(`${shop.dataFolder}/plugins`, "stock", { "f1-plugin.json": JSON.stringify({ name: "stock", title: "Stock", version: "1.0.0", f1: 1, ui: "index.ts" }), "View.vue": view(text) });
  await write("Sheets");
  await page.click("nav a", "Admin");
  await page.click("button", "Look again");
  await page.click('[aria-label="Add Stock"]');
  await page.click("dialog button.primary", "Add");
  await page.click("nav a", "Stock");
  await page.waitFor("main .made-up", "Sheets");
  await write("Boxes");
  await page.waitFor("main .made-up", "Boxes");
});
