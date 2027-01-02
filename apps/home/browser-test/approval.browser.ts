// @plugins explorer, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

let home: TestHome;

beforeAll(async () => {
  home = await startTestHome();
});

afterAll(async () => {
  await home.stop();
});

/** The names of the plugins whose UI the browser has asked for. */
const loadedPlugins = (page: Page) =>
  page.evaluate(`[...new Set(performance.getEntriesByType("resource").map(({ name }) => new URL(name).pathname).filter((path) => path.startsWith("/plugins/")).map((path) => path.split("/")[2]))].sort()`);

test("a new browser waits with its code, and is let in with an administrator code, for good", async () => {
  const page = await home.openPage();
  await page.waitFor("h1", "Waiting for approval");
  expect(await page.text()).toMatch(/\b\d{3} \d{3}\b/);
  expect(await page.text()).toContain("An administrator can approve it under Admin");
  expect(await page.text()).not.toContain("Reading lamp");

  expect(await loadedPlugins(page)).toEqual([]);
  await page.type("input", "0000-0000");
  await page.click("button", "Approve");
  await page.waitFor("[role=alert]", "The administrator code is wrong");

  await page.type("input", await home.createAdministratorCode());
  await page.click("button", "Approve");
  await page.waitFor("body", "Explorer");
  expect(await loadedPlugins(page)).toEqual(["admin", "dashboard", "explorer", "flow", "history", "notifications"]);

  await page.reload();
  await page.waitFor("body", "Explorer");
});

test("another browser is somebody else, and waits too", async () => {
  await home.openAsAdministrator();
  const other = await home.openPage();
  await other.waitFor("h1", "Waiting for approval");
});

test("a browser is approved, disabled, enabled and withdrawn from somewhere else, without anything being done in it", async () => {
  const administrator = await home.connectAdministrator();
  const page = await home.openPage();
  await page.waitFor("h1", "Waiting for approval");
  const call = (name: string, given = {}) => administrator.call(`client/${client}:calls.${name}`, given);
  const client: string = await page.evaluate(`localStorage.getItem("f1.name")`);

  await call("approve");
  await page.waitFor("nav a", "Dashboards");
  await call("setDisabled", { value: true });
  await page.waitFor("h1", "This browser is disabled");
  expect(await page.text()).not.toContain("Reading lamp");
  // It is still told after a reload, and nobody is asked for an approval.
  await page.reload();
  await page.waitFor("h1", "This browser is disabled");
  expect(await page.text()).not.toMatch(/\d{3} \d{3}/);
  await call("setDisabled", { value: false });
  await page.waitFor("nav a", "Dashboards");

  await call("setDisabled", { value: true });
  await page.waitFor("h1", "This browser is disabled");
  await call("withdraw");
  await page.waitFor("h1", "Waiting for approval");
  expect(await page.text()).toMatch(/\b\d{3} \d{3}\b/);
  administrator.close();
});

test("a disabled browser can be let in with an administrator code, which is asked for only after a click", async () => {
  const administrator = await home.connectAdministrator();
  const page = await home.openAsAdministrator();
  const client: string = await page.evaluate(`localStorage.getItem("f1.name")`);
  await administrator.call(`client/${client}:calls.setDisabled`, { value: true });
  await page.waitFor("h1", "This browser is disabled");
  expect(await page.evaluate(`document.querySelectorAll("input").length`)).toBe(0);
  await page.click("button", "Use an administrator code");
  await page.type("input", await home.createAdministratorCode());
  await page.click("button", "Enable");
  await page.waitFor("body", "Explorer");
  administrator.close();
});

test("a page that cannot connect says so and tries again by itself, also while it waits for approval", async () => {
  const page = await home.openPage();
  await page.waitFor("h1", "Waiting for approval");
  await home.restart(() => page.waitFor("body", "Home 1 cannot be used right now"));
  await page.waitFor("h1", "Waiting for approval");
  page.problems.splice(0);
});
