// @plugins admin
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { LogLine } from "@f1/core";
import { findTooSmall, findUnreadable, type Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// The log of F1 in Admin. The supervisor is made up, and the tests build on each other.
let home: TestHome;
let page: Page;
const lines: LogLine[] = [];
const listeners = new Set<(lines: readonly LogLine[]) => void>();
function add(line: Omit<LogLine, "ts">) {
  const written = { ts: new Date(2027, 0, 1, 14, 5, 9).getTime() + lines.length, ...line };
  lines.push(written);
  listeners.forEach((listener) => listener([written]));
}
const addF1 = (text: string) => add({ source: "f1/app", isError: false, text });
const supervisor = { write: add, log: { latest: () => [...lines], onLines: (listener: (lines: readonly LogLine[]) => void) => (listeners.add(listener), () => void listeners.delete(listener)) } };

const box = "main [role=log]";
const shown = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll("${box} .text")].map((text) => text.textContent)`);
const isAtEnd = `(({ scrollHeight, scrollTop, clientHeight }) => scrollHeight - scrollTop - clientHeight <= 2)(document.querySelector("${box}"))`;

beforeAll(async () => {
  for (let number = 1; number <= 100; number++) addF1(`line ${number}`);
  home = await startTestHome({ supervisor });
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
});
afterAll(() => home?.stop());

test("Admin shows the log, with the latest line in sight, and has an address for it", async () => {
  await page.click("nav a", "Admin");
  await page.click("[role=tab]", "Log");
  await page.waitFor(`${box} .line`, "line 100");
  expect(await page.evaluate("location.hash")).toBe("#/admin/log");
  await page.waitUntil("the end to be seen", isAtEnd);
  expect(await page.evaluate(`document.querySelector("${box} time").textContent`)).toMatch(/^2027-01-01 \d\d:05:09$/); // The browser can be in another time zone.
  expect(await page.evaluate(`document.querySelector("${box} .source").textContent`)).toBe("Home 1");
  addF1("a new line");
  await page.waitFor(`${box} .line`, "a new line");
  await page.waitUntil("the end to be followed", isAtEnd);
  expect(await findUnreadable(page)).toEqual([]);
});

test("whoever has scrolled up stays there, and gets a way back to the end", async () => {
  await page.turnWheel(box, -400);
  await page.waitFor("main .to-end");
  addF1("meanwhile");
  await page.waitFor("main .to-end", "1 new line");
  expect(await page.evaluate(isAtEnd)).toBe(false);
  await page.click("main .to-end");
  await page.waitUntilGone("main .to-end");
  expect(await page.evaluate(isAtEnd)).toBe(true);
});

test("the log can be filtered by the source and by stderr", async () => {
  add({ source: "plugin/flow", isError: true, text: "a flow has failed" });
  add({ source: "f1/update", isError: false, text: "downloading" });
  await page.waitFor(`${box} .line`, "downloading");
  await page.click("main .chip[data-filter=Output] .open");
  await page.click("main .chip[data-filter=Output] .menu label", "stderr");
  await page.press("Escape");
  await page.waitUntil("only stderr", `[...document.querySelectorAll("${box} .line")].every((line) => line.querySelector(".stream")?.textContent === "stderr")`);
  expect(await shown()).toContain("a flow has failed");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click("main .chip[data-filter=Output] button[aria-label*=Clear], main .chip[data-filter=Output] .clear");
  await page.waitFor(`${box} .line`, "downloading");
});

test("after a restart of F1, the log goes on, and no line is there twice", async () => {
  await home.restart(async () => addF1("the new one starts"));
  await page.waitFor(`${box} .line`, "the new one starts");
  const all = await shown();
  for (const text of ["line 100", "a new line", "the new one starts"]) expect(all.filter((each) => each === text)).toEqual([text]);
  // The connection was gone for a moment, which the browser writes in its console.
  page.problems.splice(0);
});

test("the log can be read and used on a phone", async () => {
  addF1("A long line without an end ".repeat(20));
  await page.resize(390, 760);
  await page.waitFor(`${box} .line`, "without an end");
  expect(await findUnreadable(page)).toEqual([]);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
});
