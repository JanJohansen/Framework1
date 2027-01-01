// @plugins explorer, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { light } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { openTab, startTestHome, type TestHome } from "./home.ts";

// The debug ports of an object are read only, and are in a tab of their own. Their values are followed only while it is open.
let home: TestHome;
let page: Page;
let owner: Client;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("desk", { type: [light], name: "Desk lamp" });
  await owner.patch("test-administrator/desk", {
    definition: {
      outputs: { "_temperature": { portType: "state", valueType: "number@1", description: "Inside temperature" } },
    },
  });
  await owner.patch("test-administrator/desk", { outputs: { _temperature: { value: 21 } } });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
  await page.click(".objects button", "Desk lamp");
  await page.waitFor(".object", "Debug");
});

afterAll(async () => {
  await home.stop();
});

test("the debug ports have a tab of their own, and no control in it changes a port", async () => {
  expect(await page.evaluate(`document.querySelector(".object [role=tabpanel]").textContent.includes("_temperature")`)).toBe(false);
  await openTab(page, "Debug");
  await page.waitFor(".object .port", "_temperature");
  await page.waitFor(".object .port", "21");
  expect(await page.evaluate(`document.querySelectorAll(".object [role=tabpanel] :is(input, select, textarea, button)").length`)).toBe(0);
});

test("an object without debug ports has no such tab, and shows its first one instead", async () => {
  await page.click(".objects button", "Reading lamp");
  await page.waitFor(".object h2", "Reading lamp");
  await page.waitFor(".object [role=tab][aria-selected=true]", "Control");
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=tab]")].map((tab) => tab.textContent)`)).toEqual(["Control", "Links", "About"]);
});
