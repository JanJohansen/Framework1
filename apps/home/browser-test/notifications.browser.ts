// @plugins admin, dashboard, explorer, flow, notifications
import { afterAll, beforeAll, expect, test } from "bun:test";
import { notificationsFrom, type Client, type NotificationSource } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

let home: TestHome;
/** That of an administrator. */
let page: Page;
/** That of somebody else, such as a tablet on a wall. */
let tablet: Page;
let sender: Client;
let source: NotificationSource;

beforeAll(async () => {
  home = await startTestHome();
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  tablet = await home.openPage();
  await tablet.waitFor("h1", "Waiting for approval");
  await page.click("nav a", "Admin");
  await page.click("[aria-label='Waiting for approval'] li button.primary", "Approve");
  await waitForEntries(tablet, 2);
  sender = await home.connectAdministrator("office");
  source = notificationsFrom(sender, "doors", { name: "Doors", description: "Notifications about the doors" });
});
afterAll(async () => {
  sender?.close();
  await home?.stop();
});

const popup = ".popups .notification";
const bell = ".bell > button";
const count = (which: Page) => which.evaluate(`document.querySelectorAll("${popup}").length`);

test("a popup is in the lower right corner, and closing it closes it on every page", async () => {
  await source.show({ key: "front", title: "The front door is open", level: "warning", leadsTo: "#/explorer" });
  await Promise.all([page.waitFor(`${popup}[data-severity=warning]`, "The front door is open"), tablet.waitFor(popup, "The front door is open")]);
  const { right, bottom } = await page.evaluate(`(({ right, bottom }) => ({ right: innerWidth - right, bottom: innerHeight - bottom }))(document.querySelector("${popup}").getBoundingClientRect())`);
  expect(right).toBeLessThan(20);
  expect(bottom).toBeLessThan(60);
  await page.waitFor(`${bell}[data-severity=warning]`, "1");
  expect(await findUnreadable(page)).toEqual([]);
  await tablet.click(`${popup} button`, "Close");
  await Promise.all([page.waitUntilGone(popup), tablet.waitUntilGone(popup)]);
  await page.waitFor(`${bell}[title="No notifications"]`);
});

test("popups lie over the view and take no room from it, in any corner and at any width", async () => {
  const sizeOfView = () => page.evaluate(`(({ x, y, width, height }) => ({ x, y, width, height }))(document.querySelector("main > .shown").getBoundingClientRect())`);
  /** The corner that they are in, whether they are inside the view, and whether the view beside the first one can be clicked. */
  const look = () => page.evaluate(`((view, popups, first) => {
    const top = Math.min(...popups.map((each) => each.top)), bottom = Math.max(...popups.map((each) => each.bottom));
    const isLeft = first.left - view.left < view.right - first.right;
    const beside = document.elementFromPoint(isLeft ? first.right + 4 : first.left - 4, first.top + 4);
    return {
      corner: (top - view.top < view.bottom - bottom ? "Upper" : "Lower") + (isLeft ? " left" : " right"),
      isInside: popups.every((each) => each.left >= view.left && each.right <= view.right && each.top >= view.top && each.bottom <= view.bottom),
      isFreeBeside: beside.closest(".popups") === null,
    };
  })(document.querySelector("main > .shown").getBoundingClientRect(), [...document.querySelectorAll("${popup}")].map((each) => each.getBoundingClientRect()), document.querySelector("${popup}").getBoundingClientRect())`);
  await page.resize(1440, 860);
  await page.standStill();
  const wide = await sizeOfView();
  await page.resize(390, 760);
  await page.standStill();
  const narrow = await sizeOfView();
  await page.resize(1440, 860);
  for (const name of ["one", "two", "three"]) await source.show({ key: name, title: `Window ${name} is open`, text: "It has been open for a long time", level: "warning" });
  await page.waitFor(`${popup}:nth-child(3)`);
  for (const corner of ["Upper left", "Upper right", "Lower left", "Lower right"]) {
    await page.click(bell);
    await page.choose(".bell .window select", corner);
    await page.press("Escape");
    await page.standStill();
    expect(await look()).toEqual({ corner, isInside: true, isFreeBeside: true });
    expect(await sizeOfView()).toEqual(wide);
  }
  await page.resize(390, 760);
  await page.standStill();
  expect((await look()).isInside).toBe(true);
  expect(await sizeOfView()).toEqual(narrow);
  await page.resize(1440, 860);
  await source.end();
  await page.waitUntilGone(popup);
});

test("what is for administrators is seen by nobody else", async () => {
  await source.show({ key: "for-administrators", title: "Only for some", level: "warning", to: ["role:administrator"] });
  await page.waitFor(popup, "Only for some");
  await source.show({ key: "for-all", title: "For everybody", level: "warning" });
  await tablet.waitFor(popup, "For everybody");
  expect(await count(tablet)).toBe(1);
  await source.end();
  await page.waitUntilGone(popup);
});

test("at most three popups are shown, with the most serious first, and an alarm is acknowledged", async () => {
  for (const name of ["one", "two", "three", "four"]) await source.show({ key: name, title: `Window ${name}`, level: "warning" });
  await source.show({ key: "smoke", title: "Smoke in the kitchen", level: "alarm" });
  await page.waitFor(".popups .more", "2 more");
  expect(await count(page)).toBe(3);
  await page.waitFor(`${popup}:first-child[data-severity=alarm]`, "Smoke in the kitchen");
  await page.waitFor(`${bell}[data-severity=alarm]`, "5");
  expect(await findUnreadable(page)).toEqual([]);
  await source.end();
  // Its cause is gone, and somebody must still have seen it.
  await page.waitFor(`${popup}[data-severity=alarm]`, "Ended");
  expect(await count(page)).toBe(1);
  await page.click(`${popup} button`, "Acknowledge");
  await page.waitUntilGone(popup);
});

test("information goes away by itself and stays in the notification center", async () => {
  await page.evaluate("void (window.realTimeout = setTimeout, window.setTimeout = (run, time, ...given) => realTimeout(run, time === 8000 ? 300 : time, ...given))");
  // A popup under the mouse stays.
  await page.moveMouse({ x: 700, y: 300 });
  await source.show({ title: "The post has come" });
  await page.waitFor(`${popup}[data-severity=information]`, "The post has come");
  await page.waitUntilGone(popup);
  await page.click(`${bell}[data-severity=information]`);
  await page.waitFor(".bell .window", "The post has come");
  await page.click(".bell .window a", "Notification center");
  await page.waitFor("main [aria-label='Current notifications'] li", "The post has come");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("main [aria-label='Current notifications'] li button", "Close");
  await page.waitFor("main [aria-label='Current notifications']", "No current notifications");
});

test("the log says who closed each one, and the tab is in the address", async () => {
  await page.click("[aria-label=Part] button", "Notification log");
  await page.waitFor("main [aria-label='Notification log'] li", "The post has come");
  await page.waitFor("main [aria-label='Notification log'] li", "closed");
  expect(await page.evaluate("location.hash")).toBe("#/notifications/log");
  expect(await findUnreadable(page)).toEqual([]);
});

test("an administrator chooses what a source does, and a guest can only look", async () => {
  await page.click("[aria-label=Part] button", "Sources");
  await page.choose("select[aria-label='Severity of Doors']", "Alarm");
  await page.waitUntil("the choice to be saved", `document.querySelector("select[aria-label='Severity of Doors']").value === "alarm"`);
  await source.show({ key: "back", title: "The back door is open" });
  await page.waitFor(`${popup}[data-severity=alarm]`, "The back door is open");
  await page.click("[role=switch][aria-label='Enable Doors']");
  await page.waitUntilGone(popup);
  expect(await source.show({ title: "Nobody sees this" })).toBeNull();
  await page.click("[role=switch][aria-label='Enable Doors']");
  await tablet.evaluate(`void (location.hash = "#/notifications/sources")`);
  await tablet.waitFor("main", "The role Guest may not change these");
  await tablet.waitFor("[role=switch][aria-label='Enable Doors']:disabled");
});

test("on a dashboard that fills the screen, there are popups and a small bell only while there is something", async () => {
  const board = await sender.call("dashboard/dashboards:calls.create", { name: "Wall", layout: { screen: "computer", columns: 48, cards: [] } });
  await tablet.evaluate(`void (location.hash = "#/${board}:full")`);
  await tablet.waitUntil("the footer to be gone", `!document.querySelector(".frame > footer").checkVisibility()`);
  expect(await tablet.evaluate(`document.querySelector(".bell").checkVisibility()`)).toBe(false);
  await source.show({ key: "gate", title: "The gate is open" });
  await tablet.waitFor(popup, "The gate is open");
  expect(await tablet.evaluate(`document.querySelector(".bell").checkVisibility()`)).toBe(true);
  await tablet.click(`${popup} button`);
  await tablet.waitUntil("the bell to be gone", `!document.querySelector(".bell").checkVisibility()`);
});

test("each browser chooses the corner, and everything can be used on a phone", async () => {
  await page.click(bell);
  await page.choose(".bell .window select", "Upper left");
  await page.press("Escape");
  await source.show({ key: "garage", title: "The garage is open, and nobody has closed it for a very long time" });
  await page.waitFor(`.popups.top-left .notification`);
  await tablet.waitFor(`.popups.bottom-right .notification`);
  await page.resize(390, 760);
  await page.waitFor(popup);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});

test("the example that finds low batteries is a flow, whose panel says how many devices it subscribes to", async () => {
  sender.announce("remote", { type: ["device@1"], name: "Remote", definition: { outputs: { battery: { portType: "state", name: "Battery", valueType: { type: "number@1", unit: "%" } } } }, outputs: { battery: { value: 8 } } });
  const file = await Bun.file(`${import.meta.dir}/../../../plugins/flow/examples/low-batteries.f1.json`).json();
  const { flows } = (await sender.call("flow/engine:calls.importFile", { file })) as { flows: string[] };
  await sender.call(`${flows[0]}:calls.deploy`);
  await page.resize(1440, 860);
  await page.goTo(`${home.address}/#/flow/low-batteries:selected=batteries`);
  await page.waitFor(popup, "Remote has a low battery");
  const devices = Object.keys(await sender.get({ type: "device" })).length;
  await page.waitFor(".details", `Subscribed to ${devices} objects`);
});
