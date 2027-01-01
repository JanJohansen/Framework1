// @plugins explorer, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// A device is found in the Explorer by its name, selected, and its light is switched there. The ports of a
// device are its inputs and outputs, those of its lamp and those that are named after its other entities.
let home: TestHome;
let page: Page;

beforeAll(async () => {
  home = await startTestHome();
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Reading lamp");
});

afterAll(async () => {
  await home.stop();
});

const panel = ".object";
/** The names of the ports that have something in a column of the table. */
const portsIn = (column: "in" | "out"): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll('${panel} .port:has(.${column}:not(:empty)) .name')].map((name) => name.textContent.trim())`);
/** The text of the value of a port in the panel, or undefined when there is no such port. */
const valueOf = (name: string): Promise<string | undefined> =>
  page.evaluate(`[...document.querySelectorAll('${panel} .port')].find((port) => port.querySelector(".name")?.textContent.trim() === ${JSON.stringify(name)})?.querySelector(".reading")?.textContent.replace(/\\s+/g, " ").trim()`);

test("a device is found by its name in the Explorer, and its lamp shows its ports", async () => {
  await page.type("input[type=search]", "Reading");
  await page.waitUntilGone(".objects", "Ceiling");
  await page.click(".objects button", "Reading lamp");
  await page.waitFor(`${panel} header`, "Reading lamp");
  await page.waitFor(`${panel} .port .name`, "Brightness");
  expect(await portsIn("in")).toEqual(["On", "Brightness"]);
  expect(await portsIn("out")).toEqual(["On", "Brightness", "Available", "Error"]);
});

test("the panel has room for the slider, so nothing has to be scrolled sideways", async () => {
  const tooWide = await page.evaluate(`[...document.querySelectorAll("${panel}, ${panel} *")].filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).overflowX === "auto").map((part) => part.className || part.tagName)`);
  expect(tooWide).toEqual([]);
});

test("the light is switched from the panel, and its output changes only when Home Assistant reports it", async () => {
  expect(await valueOf("On")).toBe("false");
  // Home Assistant holds the change until it reports it, as a real lamp does when it is slow.
  home.homeAssistant.holdLamps();
  await page.click(`${panel} #input-on`);
  while (home.homeAssistant.calls.length === 0) await Bun.sleep(10);
  expect(home.homeAssistant.calls.at(-1)).toMatchObject({ service: "light.turn_on", entityId: "light.reading_lamp" });
  expect(await valueOf("On")).toBe("false");
  home.homeAssistant.change("light.reading_lamp", { state: "on", changed: Date.now() / 1000 });
  await page.waitUntil("the output to be true", `[...document.querySelectorAll('${panel} .port')].some((port) => port.querySelector(".name")?.textContent.trim() === "On" && port.querySelector(".reading")?.textContent.trim() === "true")`);
});

test("a device with several entities shows the ports of each of them", async () => {
  await page.type("input[type=search]", "Hall");
  await page.waitUntilGone(".objects", "Reading lamp");
  await page.click(".objects button", "Hall plug");
  await page.waitFor(`${panel} header`, "Hall plug");
  await page.waitFor(`${panel} .port .name`, "Power");
  expect(await portsIn("out")).toEqual(["On", "Power", "Error", "Available"]);
  expect(await valueOf("Power")).toContain("12");
});

test("a command that Home Assistant refuses is said next to the switch, until one succeeds", async () => {
  await page.click(".objects button", "Hall plug");
  await page.waitFor(".object h2", "Hall plug");
  home.homeAssistant.failWith("The plug does not answer");
  await page.click('.object .port [role=switch]');
  await page.waitFor('.object .port [role=alert]', "The plug does not answer");
  home.homeAssistant.failWith(undefined);
  await page.click('.object .port [role=switch]');
  await page.waitUntilGone('.object .port [role=alert]');
});

test("while the plugin does not run, its devices are offline and cannot be used, and they return with it", async () => {
  const administrator = await home.connectAdministrator();
  await administrator.call("plugin/home-assistant:calls.setDisabled", { value: true });
  await page.waitFor(".object [role=alert]", "Offline");
  await page.click('.object .port [role=switch]');
  await page.waitFor('.object .port [role=alert]', "not connected");
  await administrator.call("plugin/home-assistant:calls.setDisabled", { value: false });
  await page.waitUntilGone(".object [role=alert]", "Offline");
  await page.click('.object .port [role=switch]');
  await page.waitUntilGone('.object .port [role=alert]');
});
