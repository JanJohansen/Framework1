// @plugins admin, dashboard, explorer, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

let home: TestHome;
/** That of an administrator. */
let page: Page;
/** That of somebody else, such as a tablet on a wall. */
let tablet: Page;
/** The made-up folder that F1 runs from. */
const folder = { version: "a", news: [] as string[], hasUnfinished: false };
let prepare = async () => {};

beforeAll(async () => {
  home = await startTestHome({
    updates: () => ({
      running: folder.version,
      release: `2026-12-28.${folder.version}`,
      versions: {
        current: async () => folder.version,
        newsSince: async (version) => (version === folder.version ? [] : folder.news),
        hasUnfinished: async () => folder.hasUnfinished,
        onChange: () => () => {},
      },
      prepare: () => prepare(),
      restart: () => void home.restart(),
    }),
  });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  tablet = await home.openPage();
  await tablet.waitFor("h1", "Waiting for approval");
  await page.click("nav a", "Admin");
  await page.choose("[aria-label='Waiting for approval'] li select", "Developer");
  await page.click("[aria-label='Waiting for approval'] li button.primary", "Approve");
  await waitForEntries(tablet, 6);
});
afterAll(() => home?.stop());

const popup = ".popups .notification";
const place = "main [aria-label='New version']";
const button = `${place} button.primary`;
const notice = "main > .notice";

function commit(version: string, ...news: string[]) {
  folder.version = version;
  folder.news = news;
}
/** Something that is gone when a page is loaded again. */
const remember = (which: Page) => which.evaluate("void (window.isStill = true)");
const isStill = (which: Page) => which.evaluate("window.isStill === true");
const waitUntilLoaded = (which: Page) => which.waitUntil("the page to be loaded again", `window.isStill === undefined && document.querySelectorAll('nav a').length === 6`);
/** The connection was gone for a moment, which the browser writes in its console. */
const forgetProblems = () => [page, tablet].forEach(({ problems }) => problems.splice(0));

test("Admin says which version runs", async () => {
  await page.click("[role=tab]", "Version");
  await page.waitFor("[aria-label='Version']", "2026-12-28.a");
  await page.waitFor("[aria-label='Version']", "It is the newest");
});

test("an administrator is told about a new version, and nobody else is", async () => {
  expect(await page.evaluate(`document.querySelector("${popup}") === null`)).toBe(true);
  commit("b", "Lamps can blink", "The history is faster");
  await page.waitFor(popup, "Lamps can blink");
  await page.click("nav a", "Explorer");
  await page.click(`${popup} a`, "There is a new version");
  await page.waitFor(`${place} li`, "Lamps can blink");
  await page.waitFor(`${place} li`, "The history is faster");
  await page.click(`${popup} button`, "Close");
  await page.waitUntilGone(popup);
  // What is new can be read and used also when nobody is told any more.
  await page.waitFor(button);
  expect(await tablet.evaluate(`document.querySelector("${popup}") === null`)).toBe(true);
});

test("the button waits while files are changed that are not committed", async () => {
  folder.hasUnfinished = true;
  await page.waitFor(place, "are being changed right now");
  expect(await page.evaluate(`document.querySelector("${button}").disabled`)).toBe(true);
  expect(await findUnreadable(page)).toEqual([]);
  folder.hasUnfinished = false;
  await page.waitFor(place, "stop for a few seconds");
});

test("one that cannot be prepared is told about, and F1 goes on", async () => {
  prepare = () => Promise.reject(new Error("A bracket is missing"));
  await remember(page);
  await page.click(button);
  await page.waitFor(`${place} [role=alert]`, "A bracket is missing");
  expect(await isStill(page)).toBe(true);
  expect(await findUnreadable(page)).toEqual([]);
});

test("F1 restarts with the new version, and every open page loads itself again at the same view", async () => {
  await tablet.click("nav a", "Flows");
  await tablet.waitFor("h1", "Flows");
  const address = await tablet.evaluate("location.href");
  await remember(tablet);
  let finish = () => {};
  prepare = () => new Promise((done) => (finish = done));
  await page.click(button);
  await page.waitFor(`${place} [role=status]`, "Preparing the new version");
  finish();
  await Promise.all([waitUntilLoaded(page), waitUntilLoaded(tablet)]);
  expect(await tablet.evaluate("location.href")).toBe(address);
  expect(await page.evaluate(`document.querySelector("${place}") === null`)).toBe(true);
  forgetProblems();
});

test("nothing is loaded again when only the connection was gone", async () => {
  await remember(tablet);
  await home.restart(() => tablet.waitFor("footer [role=status]", "No connection"));
  await tablet.waitFor("footer [role=status]", "Connected");
  await Bun.sleep(300);
  expect(await isStill(tablet)).toBe(true);
  forgetProblems();
});

test("where somebody is editing, the page asks instead, also when the dashboard with the draft is not shown", async () => {
  await page.click("nav a", "Dashboards");
  const owner = await home.connectAdministrator();
  const id = await owner.call("dashboard/dashboards:calls.create", { name: "Hall", layout: { screen: "computer", columns: 48, cards: [] } });
  owner.close();
  await page.evaluate(`void (location.hash = "#/${id}")`);
  await page.click("header button", "Edit");
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Reading lamp");
  await tablet.click("main input[type=search], main input");
  await Promise.all([remember(page), remember(tablet)]);
  commit("c", "More");
  await home.restart();
  await Promise.all([page.waitFor(notice, "There is a new version of Home 1"), tablet.waitFor(notice, "There is a new version of Home 1")]);
  expect(await Promise.all([isStill(page), isStill(tablet)])).toEqual([true, true]);
  expect(await findUnreadable(page)).toEqual([]);
  await Promise.all([page.click(`${notice} button`), tablet.click(`${notice} button`)]);
  await Promise.all([waitUntilLoaded(page), waitUntilLoaded(tablet)]);
  forgetProblems();
});

test("everything can be read and used on a phone and in another theme", async () => {
  commit("d", "A very long line about everything that is new in this version, which is written as one sentence, and which must not make the window wider than the phone is");
  await page.click("header button", "Theme");
  await page.click("label", "Violet");
  await page.press("Escape");
  await page.resize(390, 760);
  await page.click("nav a", "Admin");
  await page.waitFor(`${place} li`, "A very long line");
  expect(await findUnreadable(page)).toEqual([]);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});
