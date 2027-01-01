// @plugins admin, explorer, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import { chooseFilter, openFilter, startTestHome, type TestHome } from "./home.ts";
import { findTooSmall } from "@f1/browser-test";

let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome();
  const client = await home.connectAdministrator();
  client.announce("desk", { type: ["light@1"], name: "Desk lamp", tags: { room: ["study"], floor: ["1"] } });
  client.announce("hall", { type: ["light@1"], name: "Hall lamp", tags: { room: ["hall"], floor: ["1"] } });
  client.announce("fan", { type: ["switchable@1"], name: "Kitchen fan", tags: { room: ["kitchen"], floor: ["0"] } });
  // Each has a device of its own, so that the tag `device` has as many values as there are objects and gets no group.
  for (let number = 0; number < 30; number++) client.announce(`entity-${number}`, { type: ["light@1"], name: `Entity ${number}`, tags: { device: [`device-${number}`], room: ["attic"] } });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
});

afterAll(async () => {
  await home.stop();
});

/** The footer as it is shown. */
const footer = (): Promise<string> => page.evaluate(`document.querySelector("footer").textContent.replace(/\\s+/g, " ").trim()`);
/** The title of each filter in the left panel, also those behind "More filters". */
async function titles(): Promise<string[]> {
  await page.click("aside.left .filter-chips .more", "More filters");
  const all: string[] = await page.evaluate(`[...document.querySelectorAll("aside.left .chip")].map(({ dataset }) => dataset.filter)`);
  await page.click("aside.left .filter-chips .more", "Fewer filters");
  return all;
}
/** The values of a filter, as "label count", as they are on the screen. */
async function valuesOf(title: string): Promise<string[]> {
  const values = await openFilter(page, "aside.left", title);
  await page.press("Escape");
  return values;
}
const choose = (title: string, value: string) => chooseFilter(page, "aside.left", title, value);
/** Waits until the list shows exactly these names. */
const waitForListed = (names: string[]) => page.waitUntil(`the list shows ${names.join(", ")}`, `JSON.stringify([...document.querySelectorAll(".objects li:not(.more) .name")].map((name) => name.textContent.trim())) === ${JSON.stringify(JSON.stringify(names))}`);

test("the filters are the room and the type, and behind a button the owner and each tag with few values, but not the device", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll("aside.left .chip")].map(({ dataset }) => dataset.filter)`)).toEqual(["Room", "Type"]);
  expect(await titles()).toEqual(["Room", "Type", "Owner", "Floor"]);
});

test("each value shows how many objects there would be with it", async () => {
  expect(await valuesOf("Floor")).toEqual(["0 1", "1 2"]);
});

test("a filter that is used says what is chosen, and its cross shows all again", async () => {
  await choose("Room", "study");
  await waitForListed(["Desk lamp"]);
  expect(await footer()).toContain(" of ");
  await page.waitFor('aside.left .chip.used[data-filter="Room"]', "Room: study");
  await page.click('[aria-label="Clear Room"]');
  await page.waitFor(".objects", "Hall lamp");
  await page.waitUntilGone("aside.left .chip.used");
  expect(await footer()).not.toContain(" of ");
});

test("values in one filter are alternatives, and the filters must all fit", async () => {
  // The floor 0 is the kitchen only, so it gives nothing with the study, and is hidden.
  await choose("Room", "study");
  expect(await valuesOf("Floor")).toEqual(["1 1"]);
  await choose("Room", "hall");
  await waitForListed(["Desk lamp", "Hall lamp"]);
  expect(await valuesOf("Floor")).toEqual(["1 2"]);
  await choose("Floor", "1");
  await page.click("aside.left button", "Clear all");
  await page.waitFor(".objects", "Kitchen fan");
  await choose("Room", "kitchen");
  await waitForListed(["Kitchen fan"]);
  // The lamps have floor 1, which the kitchen does not have, so it is hidden now.
  expect(await valuesOf("Floor")).toEqual(["0 1"]);
  await choose("Room", "kitchen");
  await page.waitFor(".objects", "Hall lamp");
});

test("the search needs every word, and is shown at once, and a value that gives nothing with it is hidden", async () => {
  await page.type("input[type=search]", "desk");
  await waitForListed(["Desk lamp"]);
  expect(await valuesOf("Room")).toEqual(["study 1"]);
  await page.type("input[type=search]", "kitchen fan lamp");
  await page.waitFor("aside.left p", "No object matches");
  await page.click("aside.left button", "Clear the search and the filters");
  await page.waitFor(".objects", "Hall lamp");
  expect(await page.evaluate(`document.querySelector("input[type=search]").value`)).toBe("");
});

test("the filters start empty each time the view is opened", async () => {
  await choose("Room", "study");
  await waitForListed(["Desk lamp"]);
  await page.click("nav a", "Admin");
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Hall lamp");
  expect(await page.evaluate(`document.querySelectorAll("aside.left .chip.used").length + document.querySelector("input[type=search]").value.length`)).toBe(0);
});

test("a click outside closes the menu of a filter, and the keyboard chooses in it", async () => {
  const isOpen = () => page.evaluate(`document.querySelector("aside.left .menu:popover-open") !== null`);
  expect(await isOpen()).toBe(false);
  await openFilter(page, "aside.left", "Room");
  expect(await isOpen()).toBe(true);
  await page.click("input[type=search]");
  expect(await isOpen()).toBe(false);
  await openFilter(page, "aside.left", "Room");
  await page.evaluate(`[...document.querySelectorAll("aside.left .menu label")].find((value) => value.querySelector(".label").textContent.trim() === "study").querySelector("input").focus()`);
  await page.press("Space");
  await waitForListed(["Desk lamp"]);
  await page.press("Space");
  await page.waitFor(".objects", "Hall lamp");
  await page.press("Escape");
});

test("a filter can be chosen on a phone, where its menu is inside the page and the filters are in one row", async () => {
  await page.goTo(`${home.address}#/explorer`);
  await page.resize(390, 844);
  await page.waitFor(".objects", "Desk lamp");
  await page.click("aside.left .filter-chips .more", "More filters");
  expect(await page.evaluate(`new Set([...document.querySelectorAll("aside.left .chip")].map((chip) => chip.getBoundingClientRect().top)).size`)).toBe(1);
  await openFilter(page, "aside.left", "Room");
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate(`(() => { const { left, right } = document.querySelector(".menu:popover-open").getBoundingClientRect(); return left >= 0 && right <= innerWidth; })()`)).toBe(true);
  await page.click(".menu:popover-open label", "study");
  await waitForListed(["Desk lamp"]);
  await page.resize(1280, 760);
});
