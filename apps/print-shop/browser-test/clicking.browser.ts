// @plugins none
import { afterAll, beforeAll, expect, test } from "bun:test";
import { startTestApp, waitForEntries, type Page, type TestApp } from "@f1/browser-test";
import printShop from "../src/app.ts";

/* The browser tests themselves: that a click counts only when it has hit. */

let shop: TestApp;
let page: Page;

beforeAll(async () => {
  shop = await startTestApp({ app: printShop });
  page = await shop.openAsAdministrator();
  await waitForEntries(page, 6);
});
afterAll(() => shop?.stop());

test("a click that lands beside a button that has just moved, on the box around it, is tried again", async () => {
  await page.evaluate(`(() => {
    document.body.innerHTML = '<div id="around" style="height: 400px; padding: 20px"><button id="wanted" style="position: relative">Press me</button></div>';
    const wanted = document.querySelector("#wanted");
    wanted.addEventListener("click", () => (window.presses = (window.presses ?? 0) + 1));
    // This is set right before the mouse is pressed. A page can change its layout at just that moment.
    Object.defineProperty(window, "endClick", {
      configurable: true,
      set(endClick) {
        wanted.style.top = "200px";
        Object.defineProperty(window, "endClick", { configurable: true, writable: true, value: endClick });
      },
    });
  })()`);
  await page.click("#wanted");
  expect(await page.evaluate("window.presses")).toBe(1);
});

test("waiting goes on when the page is loaded again while it is asked", async () => {
  await page.waitUntil("the page after it was loaded again", `sessionStorage.getItem("wasLoadedAgain") !== null || new Promise(() => { sessionStorage.setItem("wasLoadedAgain", "yes"); location.reload(); })`);
  expect(await page.evaluate(`sessionStorage.getItem("wasLoadedAgain")`)).toBe("yes");
});
