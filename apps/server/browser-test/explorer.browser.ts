import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client, OwnedObject } from "@f1/sdk";
import type { Page } from "./browser.ts";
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
  await waitForEntries(page, 2);
});

afterAll(async () => {
  await home.stop();
});

/** The cells of each row of the table, as they are read on the screen. */
const rowsOnScreen = (): Promise<string[][]> =>
  page.evaluate(`[...document.querySelectorAll("main tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent.replace(/\\s+/g, " ").trim()))`);
/** The row of an object, by its name as it is shown, or undefined while it is not there. */
const rowNamed = async (name: string): Promise<string[] | undefined> => (await rowsOnScreen()).find(([shown]) => shown?.startsWith(name));

test("the Explorer is at the bottom of the navigation, next to Admin", async () => {
  expect(await page.evaluate(`[...document.querySelectorAll("nav a .name")].map((name) => name.textContent)`)).toEqual(["Admin", "Explorer"]);
});

test("the table lists every object with its name, ID, types and owner, and types, clients and plugins too", async () => {
  await page.click("nav a", "Explorer");
  await page.waitFor("main tbody", "Desk lamp");
  const lamp = await rowNamed("Desk lamp");
  expect(lamp?.[0]).toBe("Desk lamp");
  expect(lamp?.[1]).toBe("test-administrator/desk");
  expect(lamp?.[2]).toBe("light@1");
  expect(lamp?.[3]).toBe("test-administrator");
  const everything = (await rowsOnScreen()).map(([, id]) => id);
  expect(everything).toEqual(expect.arrayContaining(["home-assistant/device/ceiling", "plugin/home-assistant", "client/test-administrator"]));
});

test("the owner of a plugin is shown with the title of the plugin", async () => {
  expect(await rowNamed("Ceiling")).toEqual(expect.arrayContaining(["Ceiling", expect.any(String), expect.any(String), "Home Assistant"]));
});

test("an object without a name shows its ID, and the footer says how many there are", async () => {
  other.announce("nameless", { type: ["light@1"] });
  await page.waitFor("main tbody", "test-administrator/nameless");
  expect(await rowNamed("test-administrator/nameless")).toBeDefined();
  const count = (await rowsOnScreen()).length;
  await page.waitFor("footer", `${count} objects`);
});

test("an object that changes its name changes in the table, by itself", async () => {
  desk.patch({ name: "Bedside lamp" });
  await page.waitFor("main tbody", "Bedside lamp");
  expect(await rowNamed("Desk lamp")).toBeUndefined();
});

test("an object that goes offline is marked", async () => {
  other.announce("kiln", { type: ["light@1"], name: "Kiln lamp" });
  await page.waitFor("main tbody", "Kiln lamp");
  other.close();
  await page.waitFor("main tbody tr.offline", "Kiln lamp");
  expect(await page.evaluate(`document.querySelector("main tbody tr.offline .mark").textContent`)).toBe("offline");
});

test("an object that is removed is marked offline, since F1 keeps it for a while in case it comes back", async () => {
  desk.remove();
  await page.waitFor("main tbody tr.offline", "Bedside lamp");
});

test("when there is little room, the ID goes first, and then the types, and a phone keeps the name and the owner", async () => {
  const columnsShown = () => page.evaluate(`[...document.querySelectorAll("main thead th")].filter((header) => header.checkVisibility()).map((header) => header.textContent)`);
  await page.resize(1200, 800);
  expect(await columnsShown()).toEqual(["Name", "ID", "Types", "Owner"]);
  await page.resize(700, 800);
  expect(await columnsShown()).toEqual(["Name", "Types", "Owner"]);
  await page.resize(400, 800);
  expect(await columnsShown()).toEqual(["Name", "Owner"]);
  await page.resize(1200, 800);
});
