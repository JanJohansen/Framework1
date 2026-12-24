import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "./browser.ts";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// A device is found in the Explorer by its name, selected, and its light is switched from the panel on the right. The ports of a
// device are its inputs and outputs, named after its entities, so the panel is where a lamp is now switched.
let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome();
  page = await home.openAsAdministrator();
  await waitForEntries(page, 2);
  await page.click("nav a", "Explorer");
  await page.waitFor("main tbody", "Reading lamp");
});

afterAll(async () => {
  await home.stop();
});

const panel = "aside.right";
/** The names of the ports in a list of the panel, such as Inputs or Outputs. */
const portsIn = (title: string): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll('${panel} section[aria-label="${title}"] .name')].map((name) => name.textContent.trim())`);
/** The text of the value of a port in the panel, or undefined when there is no such port. */
const valueOf = (name: string): Promise<string | undefined> =>
  page.evaluate(`[...document.querySelectorAll("${panel} li")].find((port) => port.querySelector(".name")?.textContent.trim() === ${JSON.stringify(name)})?.querySelector(".value")?.textContent.replace(/\\s+/g, " ").trim()`);

test("a device is found by its name in the Explorer, and its lamp shows its ports on the right", async () => {
  await page.type("input[type=search]", "Reading");
  await page.waitUntilGone("main tbody", "Ceiling");
  await page.click("main tbody button", "Reading lamp");
  await page.waitFor(`${panel} header`, "Reading lamp");
  await page.waitFor(`${panel} [aria-label="Inputs"] .name`, "Brightness");
  expect(await portsIn("Inputs")).toEqual(["On", "Brightness"]);
  expect(await portsIn("Outputs")).toEqual(["On", "Brightness", "Available"]);
});

test("the panel has room for the slider, so nothing has to be scrolled sideways", async () => {
  const tooWide = await page.evaluate(`[...document.querySelectorAll("${panel}, ${panel} *")].filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).overflowX === "auto").map((part) => part.className || part.tagName)`);
  expect(tooWide).toEqual([]);
});

test("the light is switched from the panel, and its output changes only when Home Assistant reports it", async () => {
  expect(await valueOf("On")).toBe("false");
  // Home Assistant holds the change until it reports it, as a real lamp does when it is slow.
  home.homeAssistant.holdLamps();
  await page.click(`${panel} #input-light-reading_lamp-on`);
  while (home.homeAssistant.calls.length === 0) await Bun.sleep(10);
  expect(home.homeAssistant.calls.at(-1)).toMatchObject({ service: "light.turn_on", entityId: "light.reading_lamp" });
  expect(await valueOf("On")).toBe("false");
  home.homeAssistant.change("light.reading_lamp", { state: "on", changed: Date.now() / 1000 });
  await page.waitUntil("the output to be true", `[...document.querySelectorAll("${panel} li")].some((port) => port.querySelector(".name")?.textContent.trim() === "On" && port.querySelector(".value")?.textContent.trim() === "true")`);
});

test("a device with several entities shows the ports of each of them", async () => {
  await page.type("input[type=search]", "Hall");
  await page.waitUntilGone("main tbody", "Reading lamp");
  await page.click("main tbody button", "Hall plug");
  await page.waitFor(`${panel} header`, "Hall plug");
  await page.waitFor(`${panel} [aria-label="Outputs"] .name`, "Hall plug power");
  expect(await portsIn("Outputs")).toEqual(["On", "Hall plug power", "Available"]);
  expect(await valueOf("Hall plug power")).toContain("12");
});
