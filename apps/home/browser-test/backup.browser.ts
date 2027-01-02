// @plugins admin
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

let home: TestHome;
let page: Page;
/** How the page writes when the uploaded backup was made. The server of a test and the browser are not in the same time zone. */
let made: string;

beforeAll(async () => {
  home = await startTestHome();
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  const hour: number = await page.evaluate(`new Date(${new Date(2026, 11, 20, 3).getTime()}).getHours()`);
  made = `2026-12-20 ${String(hour).padStart(2, "0")}:00`;
  await page.click("nav a", "Admin");
  await page.click("[role=tab]", "Backup");
  await page.waitFor(card, "There are no backups yet");
  // The file is kept in the page instead of on the disk, so that a test can look at it and send it back.
  await page.evaluate(`void (HTMLAnchorElement.prototype.click = async function () {
    const answer = await fetch(this.href);
    window.downloaded = { status: answer.status, name: /filename="(.*)"/.exec(answer.headers.get("content-disposition"))?.[1], file: await answer.blob() };
  })`);
});

afterAll(() => home?.stop());

const card = "[aria-label=Backup]";
const rows = "[aria-label=Backups] li";

async function downloaded(): Promise<{ status: number; name: string; size: number }> {
  await page.waitUntil("a file to be downloaded", "window.downloaded !== undefined");
  return page.evaluate("({ status: downloaded.status, name: downloaded.name, size: downloaded.file.size })");
}

/** Chooses a file, which is JavaScript that makes one. */
const upload = (file: string) =>
  page.evaluate(`(() => {
    const files = new DataTransfer();
    files.items.add(${file});
    const input = document.querySelector("${card} input[type=file]");
    input.files = files.files;
    input.dispatchEvent(new Event("change"));
  })()`);

test("the card says what is in a backup, what is not, and where they are", async () => {
  await page.waitFor(card, "The settings of the plugins are in it too");
  await page.waitFor(`${card} code`, "backups");
  await page.waitFor(`${card} .configuration`, "Backups that are kept");
});

test("a copy of how it is now is downloaded, and uploaded again", async () => {
  await page.click(`${card} button`, "Download now");
  const { status, name, size } = await downloaded();
  expect([status, name]).toEqual([200, expect.stringMatching(/^framework1-.*-downloaded\.sqlite$/)]);
  expect(size).toBeGreaterThan(1000);
  await upload(`new File([downloaded.file], "framework1-2026-12-20-030000-downloaded.sqlite")`);
  await page.waitFor(rows, made);
  await page.waitFor(rows, "Uploaded");
});

test("a file that is not a backup is refused with a reason", async () => {
  await upload(`new File(["A letter"], "letter.sqlite")`);
  await page.waitFor(`${card} [role=alert]`, "not a backup");
  // The browser writes in its console what was answered.
  expect(page.problems.splice(0).filter((problem) => !problem.includes("400"))).toEqual([]);
});

test("putting one back is asked about first, and can be left with the keyboard", async () => {
  await page.click(`${rows} button`, "Restore");
  await page.waitFor("dialog[open]", `from ${made}?`);
  await page.waitFor("dialog[open]", "must be approved again");
  expect(await findUnreadable(page)).toEqual([]);
  await page.press("Escape");
  await page.waitUntilGone("dialog");
});

test("a backup is put back, F1 restarts, and the page goes on by itself", async () => {
  const administrator = await home.connectAdministrator();
  await administrator.patch("policy/numbers", { userTags: { tried: ["later"] } });
  administrator.close();
  await page.click(`${rows} button`, "Restore");
  await page.click("dialog button", "Restore and restart");
  await page.waitFor(card, `Everything but history was restored from ${made}`);
  await page.waitFor(rows, "Before a restore");
  // It has been approved after the backup was made, so it is new again.
  const again = await home.connectAdministrator();
  expect(((await again.get("policy/numbers")) as { userTags?: object }).userTags).toBeUndefined();
  again.close();
  // The connection was gone for a moment.
  page.problems.splice(0);
});

test("a developer can only read, and everything can be used on a phone and in another theme", async () => {
  const other = await home.openPage();
  await other.waitFor("h1", "Waiting for approval");
  await page.click("[role=tab]", "Clients and plugins");
  await page.choose("[aria-label='Waiting for approval'] li select", "Developer");
  await page.click("[aria-label='Waiting for approval'] li button.primary", "Approve");
  await page.click("[role=tab]", "Backup");
  await waitForEntries(other, 6);
  await other.click("nav a", "Admin");
  await other.click("[role=tab]", "Backup");
  await other.waitFor(rows, made);
  expect(await other.evaluate(`document.querySelectorAll("${card} :is(.actions, li) :is(button, input):enabled").length`)).toBe(0);

  await page.click("header button", "Theme");
  await page.click("label", "Violet");
  await page.press("Escape");
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(390, 760);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate(`(() => { const { scrollWidth, clientWidth } = document.querySelector("main .content"); return scrollWidth - clientWidth; })()`)).toBe(0);
});
