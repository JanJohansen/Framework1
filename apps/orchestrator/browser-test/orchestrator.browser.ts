import { afterAll, beforeAll, expect, test } from "bun:test";
import { startTestApp, waitForEntries, type Page, type TestApp } from "@f1/browser-test";
import orchestrator from "../src/app.ts";

let app: TestApp;
let page: Page;

beforeAll(async () => {
  app = await startTestApp({ app: orchestrator });
  page = await app.openAsAdministrator();
  await waitForEntries(page, 5);
});

afterAll(() => app?.stop());

test("the app has its own name, and the agents are the first that one sees", async () => {
  expect(await page.evaluate("document.title")).toContain("Agents 1");
  await page.waitFor("header h1", "Agents");
  await page.waitFor("main h2", "Overview");
});

test("each part has an address that leads to it", async () => {
  for (const [name, path] of [["Teams", "teams"], ["Debugger", "debugger"], ["Configuration", "configuration"]] as const) {
    await page.click("header button", name);
    await page.waitFor("main h2", name);
    expect(await page.evaluate("location.hash")).toBe(`#/orchestrator/${path}`);
  }
  await page.goTo(`${app.address}/#/orchestrator/debugger`);
  await page.waitFor("main h2", "Debugger");
});

test("the other generic plugins can be added in Admin, and nothing is about homes", async () => {
  /** Where a plugin is on the computer, which Admin shows. */
  const isFolder = /[\\/]plugins[\\/]/;
  const words = /\b(home|house|room|kitchen|lamp|framework1)s?\b/i;
  for (const entry of ["Agents", "History", "Notifications", "Explorer", "Admin"]) {
    await page.click("nav a", entry);
    await page.waitFor("header h1", entry);
    await page.standStill();
    const text: string = await page.evaluate("document.title + '\\n' + document.body.innerText");
    expect(text.replace(/framework1-[\w-]+\.sqlite/g, "").split("\n").filter((line) => words.test(line) && !isFolder.test(line))).toEqual([]);
  }
  await page.goTo(`${app.address}/#/admin/plugins`);
  await page.waitFor("main", "Dashboards");
  await page.waitFor("main", "Flows");
});
