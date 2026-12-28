import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "./usable.ts";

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
  await waitForEntries(page, 5);
  tablet = await home.openPage();
  await tablet.waitFor("h1", "Waiting for approval");
  await page.click("nav a", "Admin");
  await page.click("[aria-label='Waiting for approval'] li button.primary", "Approve");
  await waitForEntries(tablet, 5);
});
afterAll(() => home?.stop());

const mark = "header button[title='New version of Framework1']";
const button = "header .new-version button.primary";
const notice = "main > .notice";

function commit(version: string, ...news: string[]) {
  folder.version = version;
  folder.news = news;
}
/** Something that is gone when a page is loaded again. */
const remember = (which: Page) => which.evaluate("void (window.isStill = true)");
const isStill = (which: Page) => which.evaluate("window.isStill === true");
const waitUntilLoaded = (which: Page) => which.waitUntil("the page to be loaded again", "window.isStill === undefined && document.querySelectorAll('nav a').length === 5");
/** The connection was gone for a moment, which the browser writes in its console. */
const forgetProblems = () => [page, tablet].forEach(({ problems }) => problems.splice(0));

test("Admin says which version runs", async () => {
  await page.waitFor("[aria-label='Version of Framework1']", "2026-12-28.a");
});

test("a new version is marked for an administrator, and for nobody else", async () => {
  expect(await page.evaluate(`document.querySelector("${mark}") === null`)).toBe(true);
  commit("b", "Lamps can blink", "The history is faster");
  await page.waitFor(mark);
  await page.click(mark);
  await page.waitFor("header .new-version li", "Lamps can blink");
  await page.waitFor("header .new-version li", "The history is faster");
  expect(await tablet.evaluate(`document.querySelector("${mark}") === null`)).toBe(true);
});

test("the button waits while files are changed that are not committed", async () => {
  folder.hasUnfinished = true;
  await page.waitFor("header .new-version", "are being changed right now");
  expect(await page.evaluate(`document.querySelector("${button}").disabled`)).toBe(true);
  expect(await findUnreadable(page)).toEqual([]);
  folder.hasUnfinished = false;
  await page.waitFor("header .new-version", "stop for a few seconds");
});

test("one that cannot be prepared is told about, and F1 goes on", async () => {
  prepare = () => Promise.reject(new Error("A bracket is missing"));
  await remember(page);
  await page.click(button);
  await page.waitFor("header .new-version [role=alert]", "A bracket is missing");
  expect(await isStill(page)).toBe(true);
  expect(await findUnreadable(page)).toEqual([]);
});

test("F1 restarts with the new version, and every open page loads itself again at the same view", async () => {
  await tablet.click("nav a", "Explorer");
  const address = await tablet.evaluate("location.href");
  await remember(tablet);
  let finish = () => {};
  prepare = () => new Promise((done) => (finish = done));
  await page.click(button);
  await page.waitFor("header .new-version [role=status]", "is being prepared");
  finish();
  await Promise.all([waitUntilLoaded(page), waitUntilLoaded(tablet)]);
  expect(await tablet.evaluate("location.href")).toBe(address);
  expect(await page.evaluate(`document.querySelector("${mark}") === null`)).toBe(true);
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
  await Promise.all([page.waitFor(notice, "There is a new version of Framework1"), tablet.waitFor(notice, "There is a new version of Framework1")]);
  expect(await Promise.all([isStill(page), isStill(tablet)])).toEqual([true, true]);
  expect(await findUnreadable(page)).toEqual([]);
  await Promise.all([page.click(`${notice} button`), tablet.click(`${notice} button`)]);
  await Promise.all([waitUntilLoaded(page), waitUntilLoaded(tablet)]);
  forgetProblems();
});

test("everything can be read and used on a phone and in light", async () => {
  commit("d", "A very long line about everything that is new in this version, which is written as one sentence, and which must not make the window wider than the phone is");
  await page.click("header button", "Colours");
  await page.click("label", "Light");
  await page.press("Escape");
  await page.resize(390, 760);
  await page.click(mark);
  await page.waitFor("header .new-version li", "A very long line");
  expect(await findUnreadable(page)).toEqual([]);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});
