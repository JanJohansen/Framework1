// @plugins explorer
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, Subscription } from "@f1/sdk";
import { light, switchable } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// Programs shows what is running: the page's own browser, and a device that subscribes to a lamp and asks for it. The lamp is owned by
// the administrator, and the device is a program of its own, which Programs shows as a card.
let home: TestHome;
let page: Page;
let owner: Client;
let kitchen: Client;
let watching: Subscription<unknown>;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("desk", { type: [light, switchable], name: "Desk lamp", onInput: { on: () => {} } });
  kitchen = await home.connectAdministrator("kitchen-tablet");
  watching = kitchen.subscribe("test-administrator/desk");
  await watching.ready;
  await kitchen.patch("test-administrator/desk", { inputs: { on: { value: true } } });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
});

afterAll(async () => {
  watching.cancel();
  await home.stop();
});

test("Programs shows the devices and browsers that are connected, each with what it owns and subscribes to", async () => {
  await page.click("[aria-label=Part] button", "Programs");
  await page.waitFor("main", "Devices");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/programs");
  await page.waitFor("main", "Browsers");
  // The headings are there before the programs.
  await page.waitFor("main", "1 subscription");
  await page.waitFor("main", "objects owned");
});

test("choosing a card shows the program in the right panel, with what it subscribes to and asked for", async () => {
  await page.click("main .card", "kitchen-tablet");
  await page.waitFor("aside.right h2", "kitchen-tablet");
  await page.waitFor("aside.right", "test-administrator/desk");
  await page.waitFor("aside.right", "test-administrator/desk:inputs.on");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/programs:client/kitchen-tablet");
});

test("the objects of a program can be shown in Objects, with its owner chosen in the filters", async () => {
  await page.click("main .card", "test-administrator");
  await page.waitFor("aside.right h2", "test-administrator");
  await page.click("aside.right button", "Show the");
  await page.waitFor(".objects", "Desk lamp");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/owned:test-administrator");
});

test("the parts can be changed from the toolbar, and a plain object opens Objects", async () => {
  await page.click("[aria-label=Part] button", "Programs");
  await page.waitFor("main", "Devices");
  await page.click("[aria-label=Part] button", "Objects");
  await page.waitFor(".objects", "Desk lamp");
});
