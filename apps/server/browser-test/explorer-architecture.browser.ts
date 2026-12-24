import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, switchable, type Client, type Subscription } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

// Architecture draws the owner of a lamp, the administrator, on the left, and the browser that subscribes to the lamp on the right. The
// line between them is blue, and selecting it shows the lamp. The lines are reached with the keyboard, since they are buttons.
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
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor("main tbody", "Desk lamp");
});

afterAll(async () => {
  watching.cancel();
  await home.stop();
});

/** Clicks an element of the drawing, which is an SVG group, by its label for a screen reader. */
function clickLabelled(label: string) {
  return page.evaluate(`document.querySelector('[aria-label^="${label}"]').dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
}

test("Architecture draws the owner of the lamp and the browser that uses it, with a blue line between them", async () => {
  await page.click(".parts button", "Architecture");
  await page.waitFor("main svg", "test-administrator");
  await page.waitFor("main svg", "kitchen-tablet");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/architecture");
  expect(await page.evaluate(`document.querySelectorAll("main svg .line.values").length`)).toBeGreaterThan(0);
});

test("selecting a line shows the objects behind it in the right panel, and the line is in the address", async () => {
  await clickLabelled("Values from test-administrator to kitchen-tablet");
  await page.waitFor("aside.right", "test-administrator/desk");
  await page.waitFor("aside.right", "everything");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe(
    "#/explorer/architecture:values:client/test-administrator>client/kitchen-tablet",
  );
});

test("the switch for F1 adds F1 as an owner, with its objects", async () => {
  await page.click("label", "Show F1 itself");
  await page.waitFor("main svg", "F1 itself");
});

test("a program can be selected with the keyboard, and shows in the right panel", async () => {
  await page.evaluate(
    `document.querySelector('[aria-label^="kitchen-tablet,"]').dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`,
  );
  await page.waitFor("aside.right h2", "kitchen-tablet");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/architecture:client/kitchen-tablet");
});
