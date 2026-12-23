// PROTOTYPE. Tries all versions in Edge, prints what works, and saves pictures in `apps/server/dist/prototype`.
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startBrowser } from "./browser-test/browser.ts";
import { startPrototype } from "./prototype.ts";

const pictures = `${import.meta.dir}/dist/prototype`;
await mkdir(pictures, { recursive: true });
const { address, stop } = await startPrototype(0);
const browser = await startBrowser(await mkdtemp(`${tmpdir()}/f1-prototype-check-`));
const check = (what: string, ok: unknown, detail: unknown = "") => console.log(`${ok ? "OK    " : "FAILED"} ${what} ${detail}`);

async function tryVariant(variant: string) {
  const page = await browser.openPage(`${address}/?variant=${variant}#/explorer`);
  try {
    await page.waitFor("main .content", "Home Assistant");
    await Bun.sleep(400);
    await page.savePicture(`${pictures}/${variant}-1-all.png`);
    await page.click(".content button", "Kitchen tablet");
    await page.waitFor("aside.right", "client/kitchen-tablet");
    await page.savePicture(`${pictures}/${variant}-2-program.png`);
    await page.click("aside.left button", "Night script");
    await page.waitFor("aside.right", "flow/script-1");
    check(`${variant}: only the path is drawn`, !(await page.evaluate(`document.querySelector("main .content").innerText`)).includes("Heating"));
    await page.savePicture(`${pictures}/${variant}-3-log.png`);
    await page.click("aside.right label", "This browser");
    await page.click("aside.right label", "Kitchen tablet");
    await page.waitFor("aside.right", "not sent, nobody subscribes");
    await page.savePicture(`${pictures}/${variant}-4-nobody.png`);
    await page.click("aside.left button", "All programs");
    await page.click("header label", "Show those");
    await page.waitFor(".content", "Old phone");
    await page.click(".prototype-bar label");
    await page.waitFor(".content", "Attic sensor");
    await Bun.sleep(200);
    await page.savePicture(`${pictures}/${variant}-5-many.png`);
    const overlapping = await page.evaluate(`(() => { const boxes = [...document.querySelectorAll(".content .area button")].map((one) => one.getBoundingClientRect()); return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length; })()`);
    check(`${variant}: no programs lie on top of each other with 26 of them`, overlapping === 0, overlapping);
    await page.click(".prototype-bar label");
    await page.resize(390, 780);
    await Bun.sleep(400);
    await page.savePicture(`${pictures}/${variant}-6-phone.png`);
    check(`${variant}: the page is not wider than a phone`, (await page.evaluate("document.documentElement.scrollWidth")) <= 390);
  } catch (error) {
    check(`${variant}: could be used`, false, (error as Error).message.slice(0, 1500));
  }
  check(`${variant}: nothing in the console`, page.problems.length === 0, page.problems.slice(0, 3).join("\n"));
}

async function tryObjects() {
  const page = await browser.openPage(`${address}/#/explorer`);
  const picture = async (name: string) => { await Bun.sleep(300); await page.savePicture(`${pictures}/O-${name}.png`); };
  const rows = () => page.evaluate(`document.querySelectorAll(".content tbody tr").length`);
  /** How many names are cut off. */
  const cut = () => page.evaluate(`[...document.querySelectorAll(".content td button")].filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth + 1).length`);
  try {
    await page.waitFor(".content td", "Attic");
    check("Objects: every name can be read", (await cut()) === 0, await cut());
    check("Objects: lists all of them", (await rows()) > 1000, await rows());
    await picture("1-all");
    await page.click("aside.left button", "Home Assistant");
    check("Objects: what one plugin owns", (await rows()) === 962, await rows());
    await page.click("aside.left button", "Kitchen");
    await page.type("header input", "light");
    await page.waitUntil("fewer rows", `document.querySelectorAll(".content tbody tr").length < 30`);
    check("Objects: filters and the search are combined", (await rows()) > 0, await rows());
    await picture("2-filtered");
    await page.click("aside.left button", "Show all objects");
    await page.type("header input", "reading lamp");
    await page.click(".content td.wide", "light.reading_lamp");
    await page.waitFor("aside.right", "62 %");
    await picture("3-lamp");
    await page.click("aside.right button", "Follow");
    await page.waitFor("aside.right pre", "friendly_name");
    await page.click("aside.right button", "Show in Architecture");
    await page.waitFor(".box", "Home Assistant");
    await picture("4-lamp-in-architecture");
    await page.click(".box .name", "Home Assistant");
    await page.click("aside.right button", "Show what it owns in Objects");
    await page.waitFor("footer", "962 of");
    check("Objects: a program leads to what it owns", true);
    await page.waitFor("aside.right summary", "Debug");
    await page.click("aside.right summary", "Debug");
    await page.click("aside.right .debug button", "Follow");
    check("Objects: every name can be read with the panel open", (await cut()) === 0, await cut());
    await picture("5-debug");
    await page.click("aside.left button", "Show all objects");
    // Whatever is selected, the other parts can be shown.
    for (const id of ["type/light@1", "plugin/heating", "client/flow", "flow/link-3", "front-door/bell"]) {
      await page.evaluate(`location.hash = ${JSON.stringify(`#/explorer/${id}`)}`);
      for (const part of ["Programs", "Architecture", "Objects"]) { await page.click(".parts button", part); await Bun.sleep(60); }
      await page.waitFor("aside.right", id);
    }
    await page.resize(390, 780);
    await page.click("aside.right header button");
    check("Objects: every name can be read on a phone", (await cut()) === 0, await cut());
    await picture("6-phone");
    check("Objects: the page is not wider than a phone", (await page.evaluate("document.documentElement.scrollWidth")) <= 390);
  } catch (error) {
    check("Objects: could be used", false, (error as Error).message.slice(0, 1200));
  }
  check("Objects: nothing in the console", page.problems.length === 0, page.problems.slice(0, 3).join("\n"));
}

async function tryConnections() {
  const page = await browser.openPage(`${address}/?variant=D#/explorer`);
  const overlapping = () => page.evaluate(`(() => { const boxes = [...document.querySelectorAll(".box")].map((one) => one.getBoundingClientRect()); return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length; })()`);
  /** How many lines go through a box other than the two that they connect. */
  const hidden = () => page.evaluate(`(() => { const origin = document.querySelector(".canvas").getBoundingClientRect(); const boxes = [...document.querySelectorAll(".box")].map((one) => one.getBoundingClientRect());
    return [...document.querySelectorAll("path.line")].filter((line) => { const all = line.getTotalLength(); for (let at = 3; at < all - 3; at += 4) { const { x, y } = line.getPointAtLength(at); if (boxes.some((b) => x + origin.x > b.left + 2 && x + origin.x < b.right - 2 && y + origin.y > b.top + 1 && y + origin.y < b.bottom - 1)) return true; } return false; }).length; })()`);
  const picture = async (name: string) => { await Bun.sleep(400); await page.savePicture(`${pictures}/D-${name}.png`); };
  try {
    await page.waitFor(".box", "Home Assistant");
    await picture("1-all");
    await page.click(".box .name", "Flows");
    await page.waitFor("aside.right", "client/flow");
    check("D: the lines of others are dimmed", (await page.evaluate(`document.querySelectorAll("g.dim").length`)) > 0);
    await picture("2-program");
    await page.evaluate(`document.querySelector("svg g:last-child").dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
    await page.waitFor("aside.right p", "uses");
    await picture("3-line");
    await page.click("aside.left button", "All programs");
    await page.click(".all");
    await page.waitFor(".box li", "Night script");
    await picture("4-inside");
    check("D: nothing lies on top of each other when all is open", (await overlapping()) === 0);
    check("D: no line runs behind a program", (await hidden()) === 0, await hidden());
    await page.click(".unit", "Reading lamp");
    await page.waitFor("aside.right", "Is controlled by");
    check("D: the lamp leads to the script inside Flows", await page.evaluate(`[...document.querySelectorAll(".unit:not(.unlit)")].map(({ textContent }) => textContent).join() === "Reading lamp,Night script"`));
    await picture("9-lamp");
    await page.click("[aria-label='Close Flows']");
    check("D: and to Flows itself when it is closed", await page.evaluate(`[...document.querySelectorAll(".box:not(.unlit) strong")].some(({ textContent }) => textContent === "Flows")`));
    await picture("10-lamp-closed");
    await page.click("aside.right button", "Night script");
    await page.waitFor(".unit[aria-pressed=true]", "Night script");
    check("D: the panel leads from the lamp to the script, and opens Flows", true);
    await picture("11-script");
    await page.click("aside.left button", "Reading lamp");
    await picture("5-object");
    await page.click("aside.left button", "All programs");
    await page.click(".prototype-bar label");
    await page.waitFor(".box", "Attic plugin");
    await picture("6-many-inside");
    await page.click(".all");
    await picture("7-many");
    check("D: no line runs behind a program with 24 of them", (await hidden()) === 0, await hidden());
    check("D: nor with 24 programs", (await overlapping()) === 0);
    await page.click(".prototype-bar label");
    await page.resize(390, 780);
    await picture("8-phone");
    check("D: the page is not wider than a phone", (await page.evaluate("document.documentElement.scrollWidth")) <= 390);
  } catch (error) {
    check("D: could be used", false, (error as Error).message.slice(0, 1500));
  }
  check("D: nothing in the console", page.problems.length === 0, page.problems.slice(0, 3).join("\n"));
}

try {
  await Promise.all([...["A", "B", "C"].map(tryVariant), tryConnections(), tryObjects()]);
} finally {
  await browser.close();
  await stop();
}
process.exit(0);
