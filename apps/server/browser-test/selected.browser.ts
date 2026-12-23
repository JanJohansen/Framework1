import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, type Client } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "./usable.ts";

let home: TestHome;
let page: Page;
let administrator: Client;

beforeAll(async () => {
  home = await startTestHome();
  administrator = await home.connectAdministrator();
  page = await home.openAsAdministrator();
  await page.waitFor("section li", "Reading lamp");
});

afterAll(async () => {
  administrator?.close();
  await home.stop();
});

const panel = "aside.right";
const hash = () => page.evaluate("location.hash");
/** Whether the switches of a lamp are on, in the list and in the panel. */
const switches = (name: string): Promise<boolean[]> => page.evaluate(`[...document.querySelectorAll("[role=switch]")].filter(({ ariaLabel }) => ariaLabel === ${JSON.stringify(name)}).map(({ checked }) => checked)`);
const bothSwitchesAre = (name: string, on: boolean) =>
  page.waitUntil(`both switches of ${name} to be ${on ? "on" : "off"}`, `(() => { const found = [...document.querySelectorAll("[role=switch]")].filter(({ ariaLabel }) => ariaLabel === ${JSON.stringify(name)}); return found.length === 2 && found.every(({ checked }) => checked === ${on}); })()`);

test("selecting a lamp shows its details on the right, and is a part of the web address", async () => {
  expect(await page.evaluate(`document.querySelectorAll("${panel}").length`)).toBe(0);
  await page.click("section li button", "Reading lamp");
  await page.waitFor(`${panel} header`, "Reading lamp");
  expect(await hash()).toBe("#/lamps/home-assistant/light.reading_lamp");
  for (const text of ["Living room", "home-assistant/light.reading_lamp", "light@1", "dimmable-light@1", "switchable@1"]) await page.waitFor(panel, text);
  expect(await page.evaluate(`document.querySelector("section [aria-current=true]").textContent.trim()`)).toBe("Reading lamp");
  // It is opened again when the user has collapsed it, also for the same lamp.
  await page.click("header button", "Hide the right panel");
  await page.waitUntilGone(panel);
  await page.click("section li button", "Reading lamp");
  await page.waitFor(`${panel} header`, "Reading lamp");
  await page.click("section li button", "Ceiling");
  await page.waitFor(`${panel} header`, "Ceiling");
  await page.goBack();
  await page.waitFor(`${panel} header`, "Reading lamp");
});

test("a link opens a lamp, and one to a lamp that does not exist says so", async () => {
  await page.goTo(`${home.address}/#/lamps/home-assistant/light.ceiling`);
  await page.reload();
  await page.waitFor(`${panel} header`, "Ceiling");
  await page.goTo(`${home.address}/#/lamps/hue/nothing`);
  await page.waitFor(panel, "There is no lamp with the ID “hue/nothing”");
  await page.waitFor("section li", "Ceiling");
  await page.click("nav a", "Lamps");
  await page.waitUntilGone(panel);
});

test("the brightness is changed in the panel, and only for a lamp that can be dimmed", async () => {
  await page.click("section li button", "Ceiling");
  await page.waitFor(`${panel} header`, "Ceiling");
  expect(await page.evaluate(`document.querySelectorAll("input[type=range]").length`)).toBe(0);
  await page.click("section li button", "Reading lamp");
  await page.click(`${panel} input[type=range]`);
  await bothSwitchesAre("Reading lamp", true);
  await page.waitFor("section li", "50 %");
  await page.press("ArrowRight");
  await page.waitFor("section li", "51 %");
  expect(home.homeAssistant.calls.at(-1)).toMatchObject({ service: "light.turn_on", entityId: "light.reading_lamp", data: { brightness: 130 } });
});

test("what goes wrong is shown on the lamp, also in the panel, and the switch stays", async () => {
  home.homeAssistant.failWith("Too hot");
  await page.click("section [role=switch]", "Reading lamp");
  for (const place of ["section li", panel]) await page.waitFor(`${place} .error`, "Too hot");
  expect(await switches("Reading lamp")).toEqual([true, true]);
  home.homeAssistant.failWith(undefined);
  await page.click(`${panel} [role=switch]`);
  await bothSwitchesAre("Reading lamp", false);
  await page.waitUntilGone(".error");
});

test("a switch moves only when the lamp has changed, and until then the page says what is under way", async () => {
  home.homeAssistant.holdLamps();
  await page.click(`${panel} [role=switch]`);
  for (const place of ["section li", panel]) await page.waitFor(place, "Turning on …");
  expect(await switches("Reading lamp")).toEqual([false, false]);
  home.homeAssistant.change("light.reading_lamp", { state: "on", changed: Date.now() / 1000 });
  await bothSwitchesAre("Reading lamp", true);
  await page.waitUntilGone("body", "Turning on …");
  // The keyboard does the same.
  await page.evaluate(`document.querySelector("${panel} [role=switch]").focus()`);
  await page.press("Space");
  await page.waitFor(panel, "Turning off …");
  expect(await switches("Reading lamp")).toEqual([true, true]);
  home.homeAssistant.change("light.reading_lamp", { state: "off", changed: Date.now() / 1000 });
  await bothSwitchesAre("Reading lamp", false);
});

test("a lamp that cannot be switched has no controls, and says how it is", async () => {
  const lamp = administrator.announce("sun", { type: [light], name: "Sun", outputs: {} });
  await page.click("section li button", "Sun");
  await page.waitFor(`${panel} header`, "Sun");
  await page.waitFor("section li", "unknown");
  administrator.announce("moon", { type: ["moon@1", light], name: "Moon", outputs: { on: { value: true } } });
  await page.click("section li button", "Moon");
  await page.waitFor(`${panel} header`, "Moon");
  await page.waitFor(`${panel}`, "No room");
  expect(await page.evaluate(`document.querySelector("${panel} .state").textContent`)).toBe("on");
  expect(await switches("Moon")).toEqual([]);
  expect(await page.evaluate(`document.querySelectorAll("${panel} input").length`)).toBe(0);
  lamp.remove();
  await page.waitUntilGone("section li", "Sun");
});

test("a lamp whose plugin is not running says so, and cannot be used", async () => {
  await page.click("section li button", "Reading lamp");
  await page.waitFor(`${panel} [role=switch]`);
  await administrator.call("plugin/home-assistant:calls.setDisabled", { value: true });
  for (const place of ["section li.offline", panel]) await page.waitFor(place, "May be outdated, since the plugin is not running");
  expect(await switches("Reading lamp")).toEqual([]);
  expect(await page.evaluate(`document.querySelector("${panel} .state").textContent`)).toBe("off");
  expect(await findUnreadable(page)).toEqual([]);
  await administrator.call("plugin/home-assistant:calls.setDisabled", { value: false });
  await page.waitFor(`${panel} [role=switch]`);
});

test("everything can be read in light too, and used on a phone", async () => {
  await page.click("header button", "Colours");
  await page.click("label", "Light");
  await page.press("Escape");
  await page.waitUntilGone("label", "Light");
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(390, 760);
  expect(await findTooSmall(page)).toEqual([]);
  await page.click(`${panel} button`, "Hide the right panel");
  await page.waitUntilGone(panel);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await page.evaluate("document.documentElement.scrollWidth")).toBe(390);
  await page.resize(1280, 760);
});
