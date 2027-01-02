// It looks at the texts of all plugins, so it does not name any and always runs.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { settle, startTestApp, waitForEntries, type Page, type TestApp } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { startServer } from "@f1/server";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import printShop from "../src/app.ts";

// The generic plugins in an app that has nothing to do with homes.
let shop: TestApp;
let page: Page;
let owner: Client;

beforeAll(async () => {
  shop = await startTestApp({ app: printShop });
  owner = await shop.connectAdministrator();
  for (const id of ["printers/large", "flow/engine", "dashboard/dashboards"]) while ((await owner.get(`${id}:online`).catch(() => false)) !== true) await Bun.sleep(5);
  page = await shop.openPage();
});

afterAll(() => shop?.stop());

/** What would only make sense in a home, and the old name of the whole. */
const words = /\b(home|house|room|kitchen|lamp|light bulb|framework1)s?\b/gi;
/** Each such word that somebody can see, or hears from a screen reader, with some text around it. */
async function findWrongWords(where: string): Promise<string[]> {
  const shown: string = await page.evaluate(`[document.title, document.body.innerText, ...[...document.querySelectorAll("[title], [aria-label], [placeholder]")].flatMap((part) => ["title", "aria-label", "placeholder"].map((name) => part.getAttribute(name) ?? ""))].join("\\n")`);
  // The files with backups are called this in every app, Admin says which apps a plugin is made for, and where the saved data and the plugins that can be added are depends on the computer.
  const texts = shown.replaceAll(resolve(shop.dataFolder), "").replaceAll(resolve(import.meta.dir, "../../.."), "").replace(/framework1-[\w-]+\.sqlite/g, "").replace(/It is made for .*, and this app is/g, "").split("\n");
  return [...new Set(texts.filter((text) => text.search(words) >= 0).map((text) => `${where}: ${text.trim()}`))];
}

test("a new browser is met by the name of the app", async () => {
  await page.waitFor("h1", "Waiting for approval");
  expect(await findWrongWords("The screen for approval")).toEqual([]);
  await page.type("input", await shop.createAdministratorCode());
  await page.click("button", "Approve");
  await waitForEntries(page, 6);
  await page.waitFor("header .logo", "PRINT");
  expect(await page.evaluate("document.title")).toContain("The Print Shop");
});

test("the plugin of the app is used through the generic ones, and lists are grouped by its tag", async () => {
  await page.click("nav a", "Explorer");
  await page.type("[type=search]", "printer");
  await page.waitFor(".objects button", "Posters");
  await page.click(".objects button", "Large printer");
  await page.waitFor("main", "Waiting");
  await owner.call("printers/large:calls.print", { pages: 5 });
  await settle(owner);
  await page.waitFor("main", "Printed");
});

test("nothing that a user sees is about homes", async () => {
  const found: string[] = [];
  for (const entry of ["Dashboards", "Flows", "History", "Notifications", "Admin", "Explorer"]) {
    await page.click("nav a", entry);
    await page.waitFor("header h1", entry === "Notifications" ? "Notification" : entry);
    // Its list comes after its title, and has the descriptions of all objects.
    if (entry === "Explorer") await page.waitFor(".objects li");
    await page.standStill();
    found.push(...(await findWrongWords(entry)));
  }
  await page.click("nav a", "Dashboards");
  expect(found).toEqual([]);
});

test("the descriptions that developers and agents read are not about homes either", async () => {
  const all = await owner.get({ type: "type@1" } as never);
  const texts = JSON.stringify(all);
  expect([...new Set([...texts.matchAll(/[^"]*\b(home|house|room|kitchen|lamp)s?\b[^"]*/gi)].map(([text]) => text))]).toEqual([]);
});

test("another app runs at the same time, with its own data", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-other-app-`);
  const other = await startServer({ app: { name: "other", title: "Another app", shortTitle: "Other" }, port: 0, plugins: [], dataFolder: folder });
  try {
    expect(other.address).not.toBe(shop.address);
    expect(await owner.get("f1/app:outputs.title.value")).toBe("The Print Shop");
  } finally {
    await other.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
