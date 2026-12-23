import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome();
  page = await home.openAsAdministrator();
});

afterAll(async () => {
  await home.stop();
});

test("the lamps are listed by room, with what they report", async () => {
  await page.waitFor("section li", "Reading lamp");
  const rooms = await page.evaluate(`[...document.querySelectorAll("section")].map((room) => [room.querySelector("h2").textContent, ...[...room.querySelectorAll(".name")].map((name) => name.textContent)])`);
  expect(rooms).toEqual([["Kitchen", "Ceiling"], ["Living room", "Reading lamp"]]);
  await page.waitFor("li.on", "Ceiling");
  await page.waitFor("li.off", "Reading lamp");
});

/** What the left panel says about each room. */
const roomsOnTheLeft = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll("aside.left button")].map((button) => button.innerText.replace(/\\s+/g, " ").trim())`);
/** The names of the lamps that are listed. */
const listed = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll("section .name")].map((name) => name.textContent.trim())`);

test("the left panel selects a room, and says how many lamps are on", async () => {
  expect(await roomsOnTheLeft()).toEqual(["All rooms 1 on", "Kitchen 1 on", "Living room 0 on"]);
  await page.waitFor("footer", "All rooms");
  await page.click("aside.left button", "Living room");
  await page.waitUntilGone("section", "Ceiling");
  expect(await listed()).toEqual(["Reading lamp"]);
  await page.waitFor("footer", "Living room");
  expect(await page.evaluate(`document.querySelector("aside.left [aria-pressed=true]").innerText`)).toContain("Living room");
  await page.click("aside.left button", "All rooms");
  await page.waitFor("section", "Ceiling");
  expect(await listed()).toEqual(["Ceiling", "Reading lamp"]);
});

test("the toolbar hides the lamps that are off, also in a room", async () => {
  await page.choose("header select", "Only those that are on");
  await page.waitUntilGone("section", "Reading lamp");
  expect(await listed()).toEqual(["Ceiling"]);
  await page.click("aside.left button", "Living room");
  await page.waitFor("main", "No lamps are on");
  await page.click("aside.left button", "All rooms");
  await page.choose("header select", "All lamps");
  await page.waitFor("section", "Reading lamp");
});

test("the lamps are a plugin with its own styles, and share the only copy of Vue with the page", async () => {
  const scripts = await page.evaluate(`performance.getEntriesByType("resource").map(({ name }) => new URL(name).pathname).filter((path) => path.endsWith(".js")).sort()`);
  expect(scripts).toEqual([expect.stringMatching(/^\/assets\/index-.+/), expect.stringMatching(/^\/assets\/vue-[\d.]+\.js$/), expect.stringMatching(/^\/plugins\/admin\/.+/), expect.stringMatching(/^\/plugins\/explorer\/.+/), expect.stringMatching(/^\/plugins\/lamps\/.+/)]);
  expect(await page.evaluate(`getComputedStyle(document.querySelector("section li .line")).display`)).toBe("flex");
});

test("a lamp is turned on from the page", async () => {
  await page.click("section [role=switch]", "Reading lamp");
  await page.waitFor("li.on", "Reading lamp");
  expect(home.homeAssistant.calls).toEqual([expect.objectContaining({ service: "light.turn_on", entityId: "light.reading_lamp" })]);
});

test("a lamp that changes by itself changes on the page", async () => {
  home.homeAssistant.change("light.ceiling", { state: "off", changed: Date.now() / 1000 });
  await page.waitFor("li.off", "Ceiling");
});

test("a plugin that is disabled disappears from every open page at once, and returns when it is enabled", async () => {
  const administrator = await home.connectAdministrator();
  const setDisabled = (value: boolean) => administrator.call("plugin/lamps:calls.setDisabled", { value });
  const second = await home.openAsAdministrator();
  await second.waitFor("section li", "Reading lamp");
  await setDisabled(true);
  for (const open of [page, second]) await open.waitUntilGone("section li");
  await second.reload();
  await second.waitFor("body", "There is no view called “lamps”");
  // Not even loaded, as long as it is disabled.
  expect(await second.evaluate(`performance.getEntriesByType("resource").filter(({ name }) => name.includes("/plugins/lamps/")).length`)).toBe(0);
  await setDisabled(false);
  for (const open of [page, second]) await open.waitFor("section li", "Reading lamp");
  administrator.close();
});

test("the page says that the connection is lost, and goes on when F1 is back", async () => {
  await home.restart(() => page.waitFor("footer [role=status]", "No connection. Trying again"));
  await page.waitFor("footer [role=status]", "Connected");
  await page.waitFor("li.off", "Ceiling");
  await page.click("section [role=switch]", "Ceiling");
  await page.waitFor("li.on", "Ceiling");
});
