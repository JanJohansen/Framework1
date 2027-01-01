// @plugins explorer, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, OwnedObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

let home: TestHome;
let page: Page;
/** Another administrator, whose objects the tests make and change. */
let other: Client;
/** The lamp that the other administrator announces, which the tests change. */
let desk: OwnedObject;

beforeAll(async () => {
  home = await startTestHome();
  page = await home.openAsAdministrator();
  other = await home.connectAdministrator();
  desk = other.announce("desk", { type: ["light@1"], name: "Desk lamp" });
  await waitForEntries(page, 6);
});

afterAll(async () => {
  await home.stop();
});

/** The name of each object in the list, and what is below it. */
const rowsOnScreen = (): Promise<string[][]> => page.evaluate(`[...document.querySelectorAll(".objects li")].map((row) => [row.querySelector(".name").textContent, row.querySelector(".place").textContent])`);
/** The row of an object, by its name, or undefined while it is not there. */
const rowNamed = async (name: string): Promise<string[] | undefined> => (await rowsOnScreen()).find(([shown]) => shown === name);
/** What is seen of the list and of an object, which are not seen at the same time on a phone. */
const isSeen = (selector: string): Promise<boolean> => page.evaluate(`(() => { const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect() ?? {}; return !!width && document.querySelector(${JSON.stringify(selector)}).contains(document.elementFromPoint(x + width / 2, y + Math.min(height / 2, 200))); })()`);

test("the Explorer is at the bottom of the navigation, next to Admin", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll("nav a .name")].map((name) => name.textContent)`)).toEqual(["Dashboards", "Flows", "History", "Notifications", "Admin", "Explorer"]);
});

test("the list has every object of the home with its name, and its room or else its type, and types, clients and plugins when one asks for them", async () => {
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
  expect(await rowNamed("Desk lamp")).toEqual(["Desk lamp", "light@1"]);
  expect(await rowNamed("Reading lamp")).toEqual(["Reading lamp", "Living room"]);
  expect(await rowNamed("Home Assistant")).toBeUndefined();
  await page.click("aside.left label", "Show also those of F1");
  await page.waitFor(".objects", "Home Assistant");
  expect(await rowNamed("client/test-administrator")).toBeDefined();
  await page.click("aside.left label", "Show also those of F1");
  await page.waitUntilGone(".objects", "Home Assistant");
  // A search looks in all of them.
  await page.type("input[type=search]", "home assistant");
  await page.waitFor(".objects", "Home Assistant");
  await page.type("input[type=search]", "");
  await page.waitUntilGone(".objects", "Home Assistant");
  await page.waitFor("main .content", "Choose an object in the list");
});

test("an object without a name shows its ID, and the footer says how many there are", async () => {
  other.announce("nameless", { type: ["light@1"] });
  await page.waitFor(".objects", "test-administrator/nameless");
  expect(await rowNamed("test-administrator/nameless")).toBeDefined();
  const count = (await rowsOnScreen()).length;
  await page.waitFor("footer", `${count} objects`);
});

test("an object that changes its name changes in the list, by itself", async () => {
  desk.patch({ name: "Bedside lamp" });
  await page.waitFor(".objects", "Bedside lamp");
  expect(await rowNamed("Desk lamp")).toBeUndefined();
});

test("an object that goes offline is marked", async () => {
  other.announce("kiln", { type: ["light@1"], name: "Kiln lamp" });
  await page.waitFor(".objects", "Kiln lamp");
  other.close();
  await page.waitFor(".objects li.offline", "Kiln lamp");
  expect(await page.evaluate(`document.querySelector(".objects li.offline .dot").ariaLabel`)).toBe("Offline");
});

test("an object that is removed is marked offline, since F1 keeps it for a while in case it comes back", async () => {
  desk.remove();
  await page.waitFor(".objects li.offline", "Bedside lamp");
});

test("on a phone, one sees either the list or the object, and can go back and forth", async () => {
  await page.resize(390, 844);
  await page.waitUntil("the list", `document.querySelector(".objects") !== null`);
  expect(await isSeen(".objects")).toBe(true);
  await page.click(".objects button", "Reading lamp");
  await page.waitFor(".object h2", "Reading lamp");
  await page.waitUntilGone(".objects");
  expect(await isSeen(".object")).toBe(true);
  await page.click(".object button", "Objects");
  await page.waitFor(".objects button[aria-current]", "Reading lamp");
  expect(await isSeen(".objects")).toBe(true);
  // The one that is selected already can be chosen again.
  await page.click(".objects button", "Reading lamp");
  await page.waitUntilGone(".objects");
  // Everything can be used with a finger, and nothing is cut off.
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  await page.resize(1200, 800);
  await page.waitFor(".objects", "Reading lamp");
  expect(await isSeen(".object")).toBe(true);
});
