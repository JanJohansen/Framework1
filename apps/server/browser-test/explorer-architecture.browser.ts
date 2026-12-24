import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, switchable, type Client, type Subscription } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";
import { findStickingOut } from "./usable.ts";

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
  // The hub holds the lamp in a tag, so that the lamp is inside it when the owner opens its program.
  owner.announce("hub", { type: [light], name: "Hub", tags: { entities: ["test-administrator/desk"] } });
  kitchen = await home.connectAdministrator("kitchen-tablet");
  watching = kitchen.subscribe("test-administrator/desk");
  await watching.ready;
  // The browser asks for the lamp before the view is opened, so that the green line is there from the start.
  await kitchen.patch("test-administrator/desk", { inputs: { on: { value: true } } });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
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

test("what was asked for before the view was opened is drawn as a green line, and selecting it shows the input and when it was asked", async () => {
  await page.click(".parts button", "Programs");
  await page.click(".parts button", "Architecture");
  await page.waitFor("main svg", "test-administrator");
  await clickLabelled("Requests from kitchen-tablet to test-administrator");
  await page.waitFor("aside.right", "input on");
  await page.waitFor("aside.right", "last asked at");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe(
    "#/explorer/architecture:asks:client/test-administrator>client/kitchen-tablet",
  );
});

test("a switch hides the green lines, and shows them again", async () => {
  await page.click("label", "Show requests");
  await page.waitUntil("no green line", `document.querySelectorAll("main svg .line.asks").length === 0`);
  await page.click("label", "Show requests");
  await page.waitUntil("a green line again", `document.querySelectorAll("main svg .line.asks").length > 0`);
});

test("a line that has just been asked for is lit, and turns back to normal after a moment", async () => {
  await kitchen.patch("test-administrator/desk", { inputs: { on: { value: false } } });
  await page.waitUntil("a lit green line", `document.querySelectorAll("main svg .line.asks.lit").length > 0`);
  await page.waitUntil("no lit line after a moment", `document.querySelectorAll("main svg .line.asks.lit").length === 0`);
});

test("all of its options can be seen and used in the width of a tablet", async () => {
  await page.resize(834, 1112);
  await page.waitUntil("the width", "innerWidth === 834");
  expect(await findStickingOut(page)).toEqual([]);
  expect(await page.evaluate(`document.querySelector("header h1").scrollWidth - document.querySelector("header h1").clientWidth`)).toBe(0);
  await page.resize(1280, 760);
});

test("a program can be opened to show what is inside it, and an object inside can be selected", async () => {
  await page.click("button", "Show what is inside");
  await page.waitFor("main svg", "test-administrator/desk");
  await page.waitFor("main svg", "test-administrator/hub");
  await page.evaluate(
    `document.querySelector('[aria-label="test-administrator/desk, inside test-administrator"]').dispatchEvent(new MouseEvent("click", { bubbles: true }))`,
  );
  await page.waitFor("aside.right", "test-administrator/desk");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/architecture:item:test-administrator/desk");
  expect(await page.evaluate(`document.querySelectorAll("main svg .line.related").length`)).toBeGreaterThan(0);
});

test("Close all closes the programs that were opened", async () => {
  await page.click("button", "Close all");
  await page.waitUntil("nothing inside", `!document.querySelector("main svg") || !document.querySelector("main svg .item")`);
});

test("an object found in Objects is shown in Architecture with its path lit and its ports written on the lines", async () => {
  await page.evaluate(`location.hash = "#/explorer/test-administrator/desk"`);
  await page.waitFor(".object code", "test-administrator/desk");
  await page.click(".object button", "Show in Architecture");
  await page.waitFor("main svg", "everything");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/architecture:item:test-administrator/desk");
  expect(await page.evaluate(`document.querySelectorAll("main svg .line.related").length`)).toBeGreaterThan(0);
  expect(await page.evaluate(`document.querySelectorAll("main svg .dot").length`)).toBeGreaterThan(0);
});

test("choosing Objects keeps the object, and the view comes back the same after a reload", async () => {
  await page.click(".parts button", "Objects");
  expect(await page.evaluate(`decodeURIComponent(location.hash)`)).toBe("#/explorer/test-administrator/desk");
  await page.evaluate(`location.hash = "#/explorer/architecture:item:test-administrator/desk"`);
  await page.reload();
  await page.waitFor("main svg", "everything");
  expect(await page.evaluate(`document.querySelectorAll("main svg .line.values").length`)).toBeGreaterThan(0);
});

test("an object that nobody uses says so in Architecture", async () => {
  await page.evaluate(`location.hash = "#/explorer/architecture:item:test-administrator/hub"`);
  await page.waitFor("main", "Nobody uses test-administrator/hub now.");
});
