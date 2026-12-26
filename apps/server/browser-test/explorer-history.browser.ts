import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type OwnedObject } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { openTab, startTestHome, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "./usable.ts";

// The clock of an output, and the window that it opens.
let home: TestHome;
let page: Page;
let other: Client;
let pump: OwnedObject;

const minute = 60_000;
const modes = [{ value: "eco", name: "Economy" }, { value: "boost", name: "Full power" }];

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  const now = Date.now();
  const state = (name: string, valueType: unknown, recording?: string) => ({ portType: "state", valueType, name, ...(recording && { recording }) });
  pump = other.announce("pump", {
    name: "Heat pump",
    type: ["pump@1"],
    definition: {
      outputs: {
        temperature: state("Temperature", { type: "number@1", unit: "°C" }, "measurement"),
        running: state("Running", "boolean@1", "on-off"),
        mode: state("Mode", { type: "enum@1", choices: modes }, "on-off"),
        free: state("Humidity", { type: "number@1", unit: "%" }),
        pressed: { portType: "event", valueType: { type: "enum@1", choices: [{ value: "single", name: "Pressed once" }] }, name: "Button", recording: "log" },
      },
    },
    outputs: {
      temperature: { value: 20, ts: now - 50 * minute },
      running: { value: true, ts: now - 50 * minute },
      mode: { value: "eco", ts: now - 50 * minute },
      free: { value: 48, ts: now - 50 * minute },
    },
  } as never);
  await Bun.sleep(200);
  // Nothing is known of the temperature for ten minutes.
  pump.patch({ outputs: { temperature: { value: null, ts: now - 40 * minute }, running: { value: false, ts: now - 30 * minute }, mode: { value: "boost", ts: now - 10 * minute } } });
  pump.patch({ outputs: { temperature: { value: 24, ts: now - 30 * minute } } });
  pump.emitAt(now - 5 * minute, "pressed", "single");
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.click(".objects button", "Heat pump");
  await page.waitFor(".object .port", "Temperature");
});

afterAll(async () => {
  await home.stop();
});

const objectAddress = "#/explorer/test-administrator/pump";
beforeEach(async () => {
  await page.goTo(`${home.address}${objectAddress}`);
  await page.waitUntilGone("dialog");
});

const windowText = (): Promise<string> => page.evaluate(`document.querySelector("dialog")?.innerText.replace(/\\s+/g, " ") ?? ""`);
async function open(label: string) {
  await page.click(`[aria-label="History of ${label}"]`);
  await page.waitFor("dialog h2", label);
}

test("the clock of a number opens a graph of the last day, with the lowest and the highest, and what is not known", async () => {
  await open("Temperature");
  await page.waitFor("dialog dl", "Lowest");
  const text = await windowText();
  expect(text).toContain("Heat pump");
  expect(text).toContain("Lowest 20 °C");
  expect(text).toContain("Highest 24 °C");
  expect(text).toContain("Nothing is known");
  // The line is broken by the ten minutes.
  expect(await page.evaluate(`document.querySelectorAll("dialog path.line").length`)).toBe(2);
  expect(await page.evaluate(`document.querySelectorAll("dialog svg[role=slider] rect.unknown").length`)).toBe(2);
});

test("a new value is in the graph by itself", async () => {
  await open("Temperature");
  await page.waitFor("dialog dl", "24 °C");
  pump.patch({ outputs: { temperature: { value: 31.5, ts: Date.now() } } });
  await page.waitFor("dialog dl", "31.5 °C");
});

test("the range is in the web address, and one goes back in time and returns to now", async () => {
  await open("Running");
  await page.click("dialog button", "Hour");
  await page.waitUntil("the address", `decodeURIComponent(location.hash).endsWith("/pump:history:running:hour")`);
  await page.click('dialog [aria-label="One hour back"]');
  await page.waitUntil("the address", `/:history:running:hour:\\d+$/.test(decodeURIComponent(location.hash))`);
  await page.waitFor("dialog .shown", "Nothing is known of this time");
  const address = await page.evaluate("location.href");
  await page.click("dialog button", "Now");
  await page.waitFor("dialog .values", "true");
  // The address leads to the same place when the page is opened with it.
  await page.goTo(address);
  await page.reload();
  await page.waitFor("dialog .shown", "Nothing is known of this time");
  await page.click('dialog [aria-label="One hour forward"]');
  await page.waitFor("dialog .values", "true");
});

test("true and false are a band, with how long each lasted", async () => {
  await open("Running");
  await page.waitFor("dialog .values", "true");
  const text = await windowText();
  expect(text).toMatch(/true 20 min( \d s)?, 40%/);
  expect(text).toMatch(/false 30 min( \d+ s)?, 60%/);
});

test("a choice has its names, and the table says the same as the band", async () => {
  await open("Mode");
  await page.waitFor("dialog .values", "Full power");
  await page.click("dialog button", "Table");
  await page.waitFor("dialog table", "Economy");
  expect(await page.evaluate(`[...document.querySelectorAll("dialog tbody tr")].map((row) => row.cells[1].textContent)`)).toEqual(["Full power", "Economy", "Nothing is known"]);
});

test("events are a list, and a new one is the first", async () => {
  await open("Button");
  await page.waitFor("dialog table", "Pressed once");
  expect(await page.evaluate(`document.querySelectorAll("dialog tbody tr").length`)).toBe(1);
  pump.emit("pressed", "single");
  await page.waitUntil("the new one", `document.querySelectorAll("dialog tbody tr").length === 2`);
});

test("the arrow keys read the graph, and Escape closes the window and returns to the clock", async () => {
  await open("Temperature");
  await page.waitFor("dialog dl", "Lowest");
  await page.evaluate(`document.querySelector("dialog svg[role=slider]").focus()`);
  await page.press("ArrowLeft");
  await page.waitFor("dialog .reading", "°C");
  const last = await page.evaluate(`document.querySelector("dialog svg[role=slider]").getAttribute("aria-valuetext")`);
  await page.press("ArrowLeft");
  await page.waitUntil("another part", `document.querySelector("dialog svg[role=slider]").getAttribute("aria-valuetext") !== ${JSON.stringify(last)}`);
  await page.press("Escape");
  await page.waitUntilGone("dialog");
  expect(await page.evaluate("location.hash")).toBe(objectAddress);
  expect(await page.evaluate(`document.activeElement.getAttribute("aria-label")`)).toBe("History of Temperature");
});

test("the back button closes the window", async () => {
  await open("Temperature");
  await page.goBack();
  await page.waitUntilGone("dialog");
  expect(await page.evaluate("location.hash")).toBe(objectAddress);
});

test("an administrator starts recording an output, chooses another policy, and stops again", async () => {
  await open("Humidity");
  await page.waitFor("dialog footer", "This is not recorded");
  await page.click("dialog button", "Start recording");
  await page.waitFor("dialog footer option", "As the plugin suggests: Not recorded");
  await page.waitFor("dialog footer", "Every entry is kept for 30 days, then one for each hour until 1 year");
  expect((await other.get("test-administrator/pump")).recording).toEqual({ "outputs.free": "measurement" });
  await page.choose("dialog footer select", "Log");
  await page.waitFor("dialog footer .kept", "Every entry is kept for 30 days. ");
  await page.choose("dialog footer select", "As the plugin suggests");
  await page.waitFor("dialog footer", "This is not recorded");
});

/** Its objects are recorded, and so is what happens to them. */
const boiler = defineType({
  name: "test-administrator.boiler@1",
  outputs: {
    running: { portType: "state", valueType: "boolean@1", recording: "on-off" },
    rung: { portType: "event", recording: "log" },
  },
});

test("recording starts also when a whole type is not recorded, whatever the plugin suggests", async () => {
  other.announce("boiler", { name: "Boiler", type: [boiler], outputs: { running: { value: true } } });
  await other.patch("type/test-administrator.boiler@1", { recording: { all: "off" } });
  await page.goTo(`${home.address}#/explorer/test-administrator/boiler:history:running:day`);
  await page.waitFor("dialog footer", "This is not recorded");
  await page.click("dialog button", "Start recording");
  await page.waitFor("dialog footer .kept", "until 5 years");
  await other.patch("type/test-administrator.boiler@1", { recording: { all: null } });
});

test("the history of an event is a list also when its object is gone", async () => {
  const gone = other.announce("gone", { type: [boiler] });
  await other.get("test-administrator/gone");
  await Bun.sleep(100);
  gone.emitAt(Date.now() - minute, "rung");
  await other.get("test-administrator/gone");
  gone.remove();
  await page.goTo(`${home.address}#/explorer/test-administrator/gone:history:rung:day`);
  await page.waitFor("dialog table", "Happened");
});

test("the list says what the plugin suggests, and what is chosen instead can be taken back", async () => {
  await open("Mode");
  await page.waitFor("dialog footer option", "As the plugin suggests: On and off");
  await page.choose("dialog footer select", "Not recorded");
  await page.waitFor("dialog footer", "This is not recorded");
  await page.click("dialog button", "Start recording");
  await page.waitFor("dialog footer .kept", "until 5 years");
  expect(await page.evaluate(`document.querySelector("dialog footer select").value`)).toBe("");
});

test("the history is deleted after a question, and what holds now is kept", async () => {
  await open("Mode");
  await page.click("dialog button", "Table");
  await page.waitFor("dialog table", "Economy");
  await page.click("dialog button", "Delete history");
  await page.click("dialog button", "Keep it");
  await page.waitFor("dialog table", "Economy");
  await page.click("dialog button", "Delete history");
  await page.click("dialog button", "Delete it");
  await page.waitUntilGone("dialog table", "Economy");
  await page.waitFor("dialog table", "Full power");
});

test("the window leads to the policy, whose ages are changed as any other configuration", async () => {
  await open("Temperature");
  await page.click("dialog button", "Change it for everything");
  await page.waitFor(".object h2", "Measurement");
  await page.waitUntilGone("dialog");
  await openTab(page, "Configuration");
  await page.click("[data-field=everyEntry] input");
  await page.evaluate(`document.querySelector("[data-field=everyEntry] input").select()`);
  await page.type("[data-field=everyEntry] input", "10");
  await page.click("button", "Save configuration");
  await page.goTo(`${home.address}${objectAddress}`);
  await openTab(page, "Control");
  await open("Temperature");
  await page.waitFor("dialog footer .kept", "Every entry is kept for 10 days");
});

test("an administrator chooses how everything on an object, or with a type, is recorded", async () => {
  const administrator = await home.connectAdministrator("another-administrator");
  await openTab(page, "Configuration");
  await page.waitFor('[aria-label="Everything on this object"] option', "Log");
  await page.choose('[aria-label="Everything on this object"]', "Log");
  await openTab(page, "Control");
  await open("Humidity");
  await page.waitFor("dialog footer", "As the rest of the object: Log");
  await page.goTo(`${home.address}${objectAddress}`);
  await page.waitUntilGone("dialog");
  await openTab(page, "Configuration");
  // One with a choice of its own is listed, and it can be taken away.
  await administrator.patch("test-administrator/pump", { recording: { "outputs.free": "off" } });
  await page.waitFor('.object [aria-label="Recording"] .port', "Humidity");
  await page.click(".object button", "Remove the choice for Humidity");
  await page.waitUntilGone('.object [aria-label="Recording"] .port', "Humidity");
  await page.choose('[aria-label="Everything on this object"]', "As its types");
  await page.goTo(`${home.address}/#/explorer/type/light@1`);
  await openTab(page, "Configuration");
  await page.choose('[aria-label="Everything with this type"]', "Not recorded");
  while ((await administrator.get("type/light@1:recording.all").catch(() => undefined)) !== "off") await Bun.sleep(5);
  await page.choose('[aria-label="Everything with this type"]', "As the plugins suggest");
  await page.waitUntil("the choice is gone", `document.querySelector('.object [aria-label="Recording"] .count') === null`);
});

test("a browser that is no administrator sees the history and how it is recorded, and nothing that it cannot do", async () => {
  const visitor = await home.openPage();
  await visitor.waitFor("h1", "Waiting for approval");
  await other.call(`client/${await visitor.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, {});
  await visitor.waitFor("body", "Explorer");
  await visitor.goTo(`${home.address}${objectAddress}:history:temperature:day`);
  await visitor.waitFor("dialog footer", "Recorded as Measurement");
  expect(await visitor.evaluate(`document.querySelectorAll("dialog footer :is(button, select)").length`)).toBe(0);
  await visitor.goTo(`${home.address}${objectAddress}:history:free:day`);
  await visitor.waitFor("dialog footer", "An administrator can start it");
});

test("on a phone, the window has the whole screen, and nothing sticks out", async () => {
  await openTab(page, "Control");
  await page.resize(390, 844);
  // There is no room for the last day, so the value itself opens it.
  await page.click(".object .out button", "°C");
  await page.waitFor("dialog h2", "Temperature");
  await page.waitFor("dialog dl", "Lowest");
  expect(await page.evaluate(`document.querySelector("dialog").getBoundingClientRect().width`)).toBe(390);
  expect(await page.evaluate(`document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth`)).toBe(true);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(1280, 900);
});
