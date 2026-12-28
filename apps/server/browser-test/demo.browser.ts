import { afterAll, beforeAll, expect, test } from "bun:test";
import { demoPlugin } from "../src/installed-plugins.ts";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

// The demo plugin shows what a plugin can do in the Explorer. It runs here as it does with `--demo`.
let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome({ plugins: [demoPlugin] });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await open("Made-up heat pump");
});

afterAll(() => home?.stop());

async function open(name: string) {
  await page.waitFor(".objects button", name);
  await page.click(".objects button", name);
}
const isThere = (selector: string): Promise<boolean> => page.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);

test("the heat pump has a tab that is its own, made with the parts of F1, and one that is removed", async () => {
  await page.waitFor(".house", "Inside");
  await page.waitFor(".object .port", "Wanted temperature");
  expect(await page.text()).not.toContain("Service code");
  // A whole tab is taken away.
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=tab]")].map((tab) => tab.textContent)`)).toEqual(["Control", "Configuration", "About"]);
  // A day has been made up, so there is a graph at once.
  await page.waitFor('[aria-label="Inside, the last day"] svg');
  await page.click(".boosts button", "15 min");
  await page.waitFor(".house.working", "Heating the house");
});

test("its other look is a panel with the controls of F1", async () => {
  await page.choose(".look select", "Control panel");
  await page.waitFor(".panel", "21° wanted");
  expect(await isThere(".object .port")).toBe(false);
  await page.waitFor('[aria-label="Power, the last day"] svg');
  await page.click(".panel [role=switch]");
  await page.waitFor(".panel", "Turned off");
  await page.click(".panel [role=switch]");
  await page.waitFor(".panel", "21° wanted");
});

test("a value that is refused does not stay in the control, and the reason is shown", async () => {
  // It is still at full power.
  await page.choose(".panel select", "Cooling");
  await page.waitFor(".panel [role=alert]", "until it is no longer at full power");
  await page.waitUntil("the mode is as before", `document.querySelector(".panel select").selectedOptions[0].textContent === "Heating"`);
});

test("the generic look has everything", async () => {
  await page.choose(".look select", "Generic");
  await page.waitFor(".object .port", "Service code");
  await page.waitFor(".object .port", "Full power");
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=table] .group")].map((heading) => heading.textContent)`)).toEqual(["Settings"]);
});

test("the doorbell rings, and its visitors are listed", async () => {
  await open("Made-up doorbell");
  await page.waitFor('[aria-label^="Visitors"]', "Somebody is at the door");
  await page.click(".bell button");
  await page.waitFor(".bell.ringing", "Ringing");
  // The four that were made up, and this one.
  await page.waitUntil("the new visitor is in the list", `document.querySelectorAll('[aria-label^="Visitors"] tbody tr').length === 5`);
  expect(await page.evaluate(`document.querySelectorAll(".object .port").length`)).toBe(1);
});

test("in a flow, the heat pump has a node of its own, and the wanted temperature is changed in it", async () => {
  await page.resize(1440, 860);
  await page.click("nav a", "Flows");
  await page.click(".tree .new button", "+ Flow");
  await page.type('[aria-label="Name of the new flow"]', "Warmth");
  await page.click(".tree form button", "Create");
  await page.waitFor("header", "Warmth");
  await page.click("[role=tab]", "Objects");
  await page.type(".left-panel input[type=search]", "heat pump");
  await page.click(".left-panel .entry", "Made-up heat pump");
  await page.waitFor(".node .climate", "°C inside");
  await page.waitFor(".node .climate", "21°");
  await page.click(".node [aria-label=Warmer]");
  await page.waitFor(".node .climate", "22°");
  await page.waitFor(".details .port .out", "22");
});
