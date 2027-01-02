// @plugins admin, dashboard, explorer, flow, plugin-template
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// The plugin template shows what a plugin can do in the Explorer. It runs here as it does with `--template`.
let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome({ withTemplate: true });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await open("Made-up tank");
});

afterAll(() => home?.stop());

async function open(name: string) {
  await page.waitFor(".objects button", name);
  await page.click(".objects button", name);
}
const isThere = (selector: string): Promise<boolean> => page.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);

test("the tank has a tab that is its own, made with the parts of F1, and one that is removed", async () => {
  await page.waitFor(".drawing", "Level");
  await page.waitFor(".object .port", "Wanted level");
  expect(await page.text()).not.toContain("Service code");
  // A whole tab is taken away.
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=tab]")].map((tab) => tab.textContent)`)).toEqual(["Control", "Configuration", "About"]);
  // A day has been made up, so there is a graph at once.
  await page.waitFor('[aria-label="Level, the last day"] svg');
  await page.click(".boosts button", "15 min");
  await page.waitFor(".drawing.working", "Filling the tank");
});

test("its other look is a panel with the controls of F1", async () => {
  await page.choose(".look select", "Control panel");
  await page.waitFor(".panel", "60 % wanted");
  expect(await isThere(".object .port")).toBe(false);
  await page.waitFor('[aria-label="Power, the last day"] svg');
  await page.click(".panel [role=switch]");
  await page.waitFor(".panel", "Turned off");
  await page.click(".panel [role=switch]");
  await page.waitFor(".panel", "60 % wanted");
});

test("a value that is refused does not stay in the control, and the reason is shown", async () => {
  // It is still at full power.
  await page.choose(".panel select", "Emptying");
  await page.waitFor(".panel [role=alert]", "until it is no longer at full power");
  await page.waitUntil("the mode is as before", `document.querySelector(".panel select").selectedOptions[0].textContent === "Filling"`);
});

test("the default UI has everything", async () => {
  await page.choose(".look select", "Default UI");
  await page.waitFor(".object .port", "Service code");
  await page.waitFor(".object .port", "Full power");
  expect(await page.evaluate(`[...document.querySelectorAll(".object [role=table] .head strong")].map((heading) => heading.textContent)`)).toEqual(["Control", "Readings", "Settings"]);
});

/** How many bars are filled in the control of the plugin with this name. */
const barsOf = (label: string) => `[...(document.querySelector('.strength:has([aria-label="${label}"])')?.querySelectorAll(".filled") ?? [])].length`;

test("a strength is set with the control of the plugin and written as it says, in the Explorer and in a configuration", async () => {
  await page.waitFor(".object .port", "3 of 5");
  await page.evaluate(`document.querySelector('[aria-label="Stirring"]').focus()`);
  await page.press("ArrowRight");
  await page.waitFor(".object .port", "4 of 5");
  await page.waitUntil("the bars follow", `${barsOf("Stirring")} === 4`);
  await open("Made-up bell");
  await page.click(".object [role=tab]", "Configuration");
  await page.waitUntil("the volume has the same control", `${barsOf("Volume")} === 3`);
  await page.evaluate(`document.querySelector('[aria-label="Volume"]').focus()`);
  await page.press("ArrowRight");
  await page.click("button", "Save configuration");
  await page.waitFor('[aria-label="Clear Volume"]');
  await page.waitUntil("the volume is saved", `${barsOf("Volume")} === 4`);
  await page.click(".object [role=tab]", "Control");
});

test("the bell rings, and each time is listed", async () => {
  await open("Made-up bell");
  await page.waitFor('[aria-label^="Pressed"]', "Somebody has rung the bell");
  await page.click(".bell button");
  await page.waitFor(".bell.ringing", "Ringing");
  // The four that were made up, and this one.
  await page.waitUntil("the new one is in the list", `document.querySelectorAll('[aria-label^="Pressed"] tbody tr').length === 5`);
  expect(await page.evaluate(`document.querySelectorAll(".object .port").length`)).toBe(1);
});

test("in a flow, the tank has a node of its own, and the wanted level is changed in it", async () => {
  await page.resize(1440, 860);
  await page.click("nav a", "Flows");
  await page.click(".tree .new button", "New flow");
  await page.type('[aria-label="Name of the new flow"]', "Water");
  await page.click(".tree form button", "Create");
  await page.waitFor("header", "Water");
  await page.click("[role=tab]", "Objects");
  await page.type(".left-panel input[type=search]", "tank");
  await page.click(".left-panel .entry", "Made-up tank");
  await page.waitFor(".node .level", "% full");
  await page.waitFor(".node .level", "60 %");
  await page.click(".node [aria-label=More]");
  await page.waitFor(".node .level", "65 %");
  await page.waitFor(".details .port .out", "65");
  await page.waitFor(".details .port", "4 of 5");
  await page.waitFor(".details .strength");
});

test("a card on a dashboard has the control and the text too", async () => {
  const administrator = await home.connectAdministrator();
  const cards = [
    { key: "c1", x: 0, y: 0, width: 5, height: 5, type: "object", object: "plugin-template/tank", ports: ["stirring"] },
    { key: "c2", x: 5, y: 0, width: 3, height: 2, type: "value", object: "plugin-template/tank", output: "stirring" },
  ];
  const board = (await administrator.call("dashboard/dashboards:calls.create", { name: "Water", layout: { screen: "computer", cards } } as never)) as string;
  await page.goTo(`${home.address}/#/${board}`);
  await page.waitFor('[data-card="c2"] .value', "4 of 5");
  const label = "Stirring of Made-up tank";
  await page.waitUntil("the control is on the card", `${barsOf(label)} === 4`);
  await page.evaluate(`document.querySelector('[aria-label="${label}"]').focus()`);
  await page.press("ArrowRight");
  await page.waitFor('[data-card="c2"] .value', "5 of 5");
});

test("without the plugin, a strength is a number between two others", async () => {
  await page.click("nav a", "Admin");
  await page.click("main [role=switch]", "Plugin template is enabled");
  await page.waitFor('.health[aria-label="Plugin template: is disabled"]');
  await page.click("nav a", "Explorer");
  await open("Made-up tank");
  await page.waitFor('.object .port .slider [aria-label="Stirring"][max="5"]');
  expect(await isThere(".strength")).toBe(false);
  expect(await page.text()).not.toContain("5 of 5");
});
