// @plugins admin, explorer, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { light } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// The search in the top bar is found from any view. Here the page starts in Admin, so the Explorer is not open at first.
let home: TestHome;
let page: Page;
let other: Client;

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  for (let number = 1; number <= 25; number++) {
    other.announce(`search-lamp-${String(number).padStart(2, "0")}`, { type: [light], name: `Search lamp ${String(number).padStart(2, "0")}` });
  }
  page = await home.openAsAdministrator();
  await page.click("nav a", "Admin");
});

afterAll(async () => {
  await home.stop();
});

const searchField = '[role="dialog"] input[type="search"]';
const isWindowOpen = () => page.evaluate(`document.querySelector('[role="dialog"][aria-label="Search objects"]')?.matches(":popover-open") ?? false`);

test("the top bar has a search for objects, which opens a window with a field that is ready to type in", async () => {
  await page.click("header button", "Search objects");
  await page.waitUntil("the window open", `document.querySelector('[role="dialog"][aria-label="Search objects"]').matches(":popover-open")`);
  // The field is put in focus once the window has its content, which comes just after it opens.
  await page.waitUntil("the field to have the focus", `document.activeElement?.matches('[role="dialog"] input[type="search"]') === true`);
});

test("the search finds objects by name, shows the first 20, and says how many there are", async () => {
  await page.type(searchField, "Search lamp");
  await page.waitFor('[role="dialog"]', "20 of 25 shown");
  expect(await page.evaluate(`document.querySelectorAll('[role="dialog"] li').length`)).toBe(20);
});

test("a search with no match says so", async () => {
  await page.type(searchField, "no such thing");
  await page.waitFor('[role="dialog"]', "No object matches.");
});

test("choosing an object opens it in the Explorer, and closes the window", async () => {
  await page.type(searchField, "Search lamp 07");
  await page.waitFor('[role="dialog"]', "Search lamp 07");
  await page.click('[role="dialog"] li button', "Search lamp 07");
  await page.waitFor(".objects", "Search lamp 07");
  await page.waitFor(".object h2", "Search lamp 07");
  expect(await page.evaluate(`location.hash`)).toBe("#/explorer/test-administrator/search-lamp-07");
  expect(await isWindowOpen()).toBe(false);
});
