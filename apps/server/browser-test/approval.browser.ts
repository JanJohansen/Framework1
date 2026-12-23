import { afterAll, beforeAll, expect, test } from "bun:test";
import { startTestHome, type TestHome } from "./home.ts";

let home: TestHome;

beforeAll(async () => {
  home = await startTestHome();
});

afterAll(async () => {
  await home.stop();
});

test("a new browser waits with its code, and is let in with an administrator code, for good", async () => {
  const page = await home.openPage();
  await page.waitFor("h1", "Waiting for approval");
  expect(await page.text()).toMatch(/\b\d{3} \d{3}\b/);
  expect(await page.text()).not.toContain("Reading lamp");

  await page.type("input", "0000-0000");
  await page.click("button", "Approve");
  await page.waitFor("[role=alert]", "The administrator code is wrong");

  await page.type("input", await home.createAdministratorCode());
  await page.click("button", "Approve");
  await page.waitFor("body", "Reading lamp");

  await page.reload();
  await page.waitFor("body", "Reading lamp");
});

test("another browser is somebody else, and waits too", async () => {
  await home.openAsAdministrator();
  const other = await home.openPage();
  await other.waitFor("h1", "Waiting for approval");
});
