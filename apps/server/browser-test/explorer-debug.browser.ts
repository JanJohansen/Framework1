import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, type Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

// The debug ports of an object are read only, and their section is closed at first. Its values are followed only while it is open.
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
  await page.waitFor("main tbody", "Desk lamp");
  await page.click("main tbody button", "Desk lamp");
  await page.waitFor("aside.right", "Debug");
});

afterAll(async () => {
  await home.stop();
});

test("the debug section is closed at first, and no control in it changes a port", async () => {
  expect(await page.evaluate(`document.querySelector("aside.right details.debug").open`)).toBe(false);
  expect(await page.evaluate(`document.querySelectorAll("aside.right details.debug input, aside.right details.debug select, aside.right details.debug textarea").length`)).toBe(0);
});

test("the section opens to show the value, and closes again", async () => {
  await page.click("aside.right details.debug summary", "Debug");
  await page.waitFor("aside.right details.debug", "_temperature");
  expect(await page.evaluate(`document.querySelector("aside.right details.debug").open`)).toBe(true);
  await page.click("aside.right details.debug summary", "Debug");
  expect(await page.evaluate(`document.querySelector("aside.right details.debug").open`)).toBe(false);
});
