// @plugins history
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type LiveObject, type OwnedObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { chooseFilter, settle, startTestHome, waitForEntries, type TestHome } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// The History plugin: browsing several outputs, and choosing what is recorded.
let home: TestHome;
let page: Page;
let other: Client;
let pump: OwnedObject;

const minute = 60_000;
const state = (name: string, valueType: unknown, recording?: boolean) => ({ portType: "state", valueType, name, ...(recording && { recording }) });

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  const now = Date.now();
  pump = other.announce("pump", {
    name: "Heat pump",
    type: [defineType({ name: "test-administrator.pump@1", outputs: {} })],
    definition: {
      outputs: {
        temperature: state("Temperature", { type: "number@1", unit: "°C" }, true),
        outside: state("Outside", { type: "number@1", unit: "°C" }, true),
        power: state("Power", { type: "number@1", unit: "W" }, true),
        running: state("Running", "boolean@1", true),
        free: state("Humidity", { type: "number@1", unit: "%" }),
        pressed: { portType: "event", valueType: { type: "enum@1", choices: [{ value: "single", name: "Pressed once" }] }, name: "Button", recording: true },
      },
    },
    outputs: Object.fromEntries(Object.entries({ temperature: 20, outside: 5, power: 900, running: true, free: 48 }).map(([name, value]) => [name, { value, ts: now - 50 * minute }])),
  } as never);
  const gone = other.announce("gone", { name: "Old sensor", type: ["sensor@1"], definition: { outputs: { level: state("Level", "number@1", true) } }, outputs: { level: { value: 1, ts: now - 40 * minute } } } as never);
  await settle(other);
  pump.patch({ outputs: { temperature: { value: 24, ts: now - 30 * minute }, running: { value: false, ts: now - 30 * minute } } });
  pump.emitAt(now - 5 * minute, "pressed", "single");
  gone.remove();
  page = await home.openAsAdministrator();
  // A page that has just come opens its first entry, which would replace an address that is given before that.
  await waitForEntries(page, 6);
});

afterAll(async () => {
  await home.stop();
});

/** Every test begins with an address of its own, and with nothing left of the one before. */
async function goTo(path: string) {
  await page.goTo(`${home.address}/#/history${path}`);
  await page.reload();
}
const hash = (): Promise<string> => page.evaluate("decodeURIComponent(location.hash)");
const count = (selector: string): Promise<number> => page.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
const choose = (label: string) => page.click(".picker label", label);
beforeEach(() => page.resize(1280, 900));

test("outputs are chosen in the list, and those with the same unit share a graph", async () => {
  await goTo("/browse:list=build");
  await page.waitFor("main", "Choose what to look at");
  await page.click(".picker button", "Heat pump");
  await page.waitFor(".picker label", "Temperature");
  for (const label of ["Temperature", "Outside", "Power", "Running", "Button"]) await choose(label);
  await page.waitFor(".outputs", "Button");
  await page.waitUntil("all of them", `document.querySelectorAll(".drawn .graph").length === 2 && document.querySelectorAll(".drawn .row").length === 2`);
  expect(await count('.drawn .graph[data-unit="°C"] path.line')).toBe(2);
  await page.waitUntil("the event", `document.querySelectorAll(".drawn .row .mark").length === 1`);
  // What is not recorded and has no history is not in the list.
  expect(await page.evaluate(`document.querySelector(".picker").innerText.includes("Humidity")`)).toBe(false);
  // The address leads to the same.
  const address = await hash();
  await page.reload();
  await page.waitUntil("the same", `document.querySelectorAll(".drawn .graph").length === 2 && document.querySelectorAll(".drawn .row").length === 2`);
  expect(await hash()).toBe(address);
});

const all = `Array.from(document.querySelectorAll(".outputs li"))`;
const openAll = async () => {
  await goTo("/browse:list=build");
  await page.click(".picker button", "Heat pump");
  await page.waitFor(".picker label", "Temperature");
  for (const label of ["Temperature", "Running", "Button"]) await choose(label);
  await page.click(".controls button", "Hour");
  await page.waitUntil("the history", `document.querySelectorAll(".drawn path.line").length === 1 && document.querySelectorAll(".drawn .part").length > 1`);
};

test("pointing at a moment says what each of them was then, also with the keys", async () => {
  await openAll();
  const svg = `document.querySelector(".drawn svg")`;
  const box = await page.evaluate(`(({ x, y, width, height }) => ({ x, y, width, height }))(${svg}.getBoundingClientRect())`);
  // 45 of 60 minutes ago.
  await page.evaluate(`${svg}.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: ${box.x + box.width * 0.28}, clientY: ${box.y + 40} }))`);
  await page.waitFor(".outputs", "20 °C");
  expect(await page.evaluate(`${all}[1].querySelector(".reading").textContent`)).toBe("true");
  await page.evaluate(`${svg}.dispatchEvent(new PointerEvent("pointerleave"))`);
  await page.evaluate(`${svg}.focus()`);
  await page.press("ArrowLeft");
  await page.waitUntil("another moment", `${all}[1].querySelector(".reading").textContent === "false"`);
});

test("dragging zooms to a part, the buttons move and zoom, and Now follows again", async () => {
  await openAll();
  await page.drag(".drawn svg", 200);
  await page.waitUntil("no usual length", `document.querySelector('[aria-label="How much"] [aria-pressed=true]') === null`);
  const marked = await hash();
  await page.click('.controls [aria-label="Zoom out"]');
  await page.waitUntil("another period", `decodeURIComponent(location.hash) !== ${JSON.stringify(marked)}`);
  await page.click('.controls [aria-label="Back"]');
  await page.click(".controls button", "Now");
  await page.waitUntil("it ends now", `document.querySelector('.controls [aria-label="Forward"]').disabled`);
});

test("what happens now is there by itself, in the drawing and in the list", async () => {
  await openAll();
  await page.waitFor(".log table", "Pressed once");
  const before = await count(".drawn .row .mark");
  pump.emit("pressed", "single");
  await page.waitUntil("the new one", `document.querySelectorAll(".drawn .row .mark").length === ${before + 1}`);
  pump.patch({ outputs: { temperature: { value: 31.5 } } });
  await page.waitFor(".outputs", "31.5 °C");
});

test("the log has the time, the object, the port and the value, and is saved as a file", async () => {
  await openAll();
  await page.waitFor(".log table", "Pressed once");
  expect(await page.evaluate(`[...document.querySelectorAll(".log th")].map((cell) => cell.textContent)`)).toEqual(["Time", "Object", "Port", "Value"]);
  const row = `[...document.querySelectorAll(".log tbody tr")].at(-1)`;
  expect(await page.evaluate(`[...${row}.cells].slice(1).map((cell) => cell.textContent)`)).toEqual(["Heat pump", "Running", "true"]);
  expect(await page.evaluate(`${row}.offsetHeight`)).toBeLessThan(24);
  await page.evaluate(`(() => {
    let blob;
    URL.createObjectURL = (given) => ((blob = given), "blob:nothing");
    HTMLAnchorElement.prototype.click = function () { window.savedFile = { name: this.download, blob }; };
  })()`);
  await page.click(".log button", "Export CSV");
  expect(await page.evaluate("window.savedFile.name")).toMatch(/^F1 log .*\.csv$/);
  expect(await page.evaluate("window.savedFile.blob.text()")).toContain(",Heat pump,Running,test-administrator/pump:outputs.running,false");
  await page.click(".log button", "Export JSONL");
  expect(await page.evaluate("window.savedFile.name")).toMatch(/\.jsonl$/);
  expect(await page.evaluate("window.savedFile.blob.text()")).toContain('"port":"Button","address":"test-administrator/pump:outputs.pressed","value":"single"');
});

test("numbers are in the log and in its file when one asks for them, also when there is nothing else", async () => {
  await goTo("/browse:list=build");
  await page.click(".picker button", "Heat pump");
  await page.waitFor(".picker label", "Temperature");
  await choose("Temperature");
  await page.waitFor(".log", "Numbers are left out");
  await page.click(".log label", "Numbers");
  await page.waitFor(".log tbody", "24 °C");
  await page.reload();
  await page.waitFor(".log tbody", "24 °C");
  await page.click(".log label", "Numbers");
  await page.waitUntilGone(".log", "24 °C");
});

test("there is a faint line where a new day begins", async () => {
  await openAll();
  await page.click(".controls button", "Week");
  await page.waitUntil("a line for each midnight", `document.querySelectorAll(".drawn .midnight").length === 7`);
  await page.click(".controls button", "Year");
  await page.waitUntil("none, since they are too close", `document.querySelectorAll(".drawn .midnight").length === 0`);
});

test("the list is filtered by the type of value", async () => {
  await goTo("/browse:list=build");
  await chooseFilter(page, ".picker", "Type of value", "Boolean");
  await page.click(".picker button", "Heat pump");
  await page.waitFor(".picker label", "Running");
  expect(await count(".picker label")).toBe(1);
  await chooseFilter(page, ".picker", "Type of value", "Number");
  await page.waitFor(".picker label", "Temperature");
  // The object is gone, and only its history says that it was a number.
  await page.waitFor(".picker", "Is gone");
});

test("an output is removed again, and the history of an object that is gone can be seen", async () => {
  await openAll();
  await page.click('.outputs [aria-label="Remove Temperature of Heat pump"]');
  await page.waitUntilGone(".outputs", "Temperature");
  await goTo("/browse:list=build");
  await page.waitFor(".picker", "Is gone");
});

test("the policies have a part of their own, with how much room it takes and what is fetched", async () => {
  await goTo("/browse:list=build");
  await page.click("[aria-label=Part] button", "Policies");
  await page.waitFor("dl", "Takes now");
  await page.waitFor('[aria-label="Policies"]', "Every entry is kept for 30 days");
  for (const card of ["Who decides", "Whole types", "Earlier history"]) await page.waitFor(`[aria-label="${card}"]`);
  expect(await hash()).toBe("#/history/policies");
  await page.goBack();
  await page.waitFor("main", "Choose what to look at");
});

test("the recording part lists what is recorded", async () => {
  await goTo("/browse:list=build");
  await page.click("[aria-label=Part] button", "Recording");
  await page.waitFor(".recording li[data-object]", "Heat pump");
  // What applies to everything has a part of its own.
  expect(await count("main .card")).toBe(1);
  await page.type('[aria-label="Find an object"]', "heat");
  await page.waitUntil("one object", `document.querySelectorAll(".recording li[data-object]").length === 1`);
  await page.click(".recording .object", "Heat pump");
  await page.waitFor('[data-output="free"]', "Humidity");
  await page.reload();
  await page.waitFor('[data-output="temperature"]', "Temperature");
  expect(await page.evaluate(`document.querySelector('[aria-label="Find an object"]').value`)).toBe("heat");
});

const openPump = async (which: "recorded" | "all" = "recorded") => {
  await goTo("/recording");
  await chooseFilter(page, ".recording", "Which", which === "all" ? "All" : "Recorded");
  await page.click(".recording .object", "Heat pump");
  await page.waitFor('[data-output="free"] select option', "Recorded");
};
const recordingOf = async (id: string) => ((await other.get(id)) as LiveObject).recording ?? {};

test("an administrator chooses for one output, for the whole object and for a whole type", async () => {
  await openPump();
  await page.choose('[aria-label="Recording of Humidity"]', "Recorded");
  // The policy follows from the type.
  await page.waitFor('[data-output="free"]', "Kept as Numbers");
  // Nobody can tell yet how much room it takes, so nothing is said about it.
  expect(await page.evaluate(`document.querySelector('[data-output="free"]').textContent`)).not.toContain("In the end");
  await page.waitFor('[data-output="running"]', "Kept as Booleans and choices");
  expect(await recordingOf("test-administrator/pump")).toEqual({ "outputs.free": true });
  await page.choose('[aria-label="Recording of Humidity"]', "As the plugin suggests");
  await page.waitFor('[data-output="free"] option', "As the plugin suggests: Not recorded");
  await page.choose('[aria-label="Everything on Heat pump"]', "Recorded");
  await page.waitFor('[data-output="free"] option', "As the whole object: Recorded");
  await page.choose('[aria-label="Everything on Heat pump"]', "Each output by itself");
  await page.waitFor('[data-output="free"] option', "As the plugin suggests: Not recorded");
  await goTo("/policies");
  await page.click("summary", "Whole types");
  await page.choose('[aria-label="Everything with the type Pump"]', "Not recorded");
  await page.waitFor("summary", "1 with a choice");
  expect(await recordingOf("type/test-administrator.pump@1")).toEqual({ all: false });
  // Nothing of it is recorded any more, so it has left the list of what is.
  await openPump("all");
  await page.waitFor('[data-output="running"] option', "As the type Pump: Not recorded");
  await goTo("/policies");
  await page.click("summary", "Whole types");
  await page.choose('[aria-label="Everything with the type Pump"]', "As the plugins suggest");
  await page.waitFor("summary", "Nothing is chosen");
});

test("Browse opens the output in the other part, and the back button returns", async () => {
  await openPump();
  await page.click('[aria-label="Browse Running"]');
  await page.waitFor(".outputs", "Running");
  await page.goBack();
  await page.waitFor('[data-output="running"]', "Running");
});

test("the ages of a policy are changed there", async () => {
  await goTo("/policies");
  await page.click('[aria-label="Change Numbers"]');
  await page.waitFor("[data-field=everyEntry] input");
  await page.evaluate(`document.querySelector("[data-field=everyEntry] input").select()`);
  await page.type("[data-field=everyEntry] input", "10");
  await page.click("button", "Save configuration");
  await page.waitFor('[aria-label="Policies"]', "Every entry is kept for 10 days");
});

test("the history of an object that is gone is deleted after a question", async () => {
  await goTo("/recording");
  await chooseFilter(page, ".recording", "Which", "Gone, with history left");
  await page.click(".recording .object", "test-administrator/gone");
  await page.click("button", "Delete its history");
  await page.click("button", "Keep it");
  await page.click("button", "Delete its history");
  await page.click("button", "Delete it");
  await page.waitUntilGone(".recording .object", "test-administrator/gone");
});

test("it says what a plugin could not give of its earlier history, and an administrator has it fetched again", async () => {
  let isWorking = false;
  const early = Date.now() - 50 * minute;
  const meter = other.announce("meter", {
    name: "Water meter",
    type: ["sensor@1"],
    definition: { outputs: { level: state("Water used", "number@1", true) } },
    // F1 waits a minute before it asks about something new.
    outputs: { level: { value: 9, ts: early + 10 * minute } },
    onHistory: () => {
      if (!isWorking) throw new Error("The meter does not answer");
      return { entries: [{ ts: early, value: 7 }] };
    },
  } as never);
  await goTo("/policies");
  await page.click('[aria-label="Earlier history"] button', "Fetch again");
  await page.waitFor('[aria-label="Not fetched"]', "Water meter, Water used");
  await page.waitFor('[aria-label="Not fetched"]', "The meter does not answer");
  expect(await findUnreadable(page)).toEqual([]);
  isWorking = true;
  await page.waitFor('[aria-label="Earlier history"] [role=status]', "Finished, except for what could not be fetched");
  await page.click('[aria-label="Earlier history"] button', "Fetch again");
  await page.waitFor('[aria-label="Earlier history"] [role=status]', "Everything is fetched. Last done 20");
  const { entries } = await other.get("test-administrator/meter:outputs.level", { history: {} });
  expect(entries).toContainEqual({ ts: early, value: 7 });
  meter.remove();
});

test("a browser that is no administrator sees it all, and can change nothing", async () => {
  const visitor = await home.openPage();
  await visitor.waitFor("h1", "Waiting for approval");
  await other.call(`client/${await visitor.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, {});
  await waitForEntries(visitor, 5);
  await visitor.goTo(`${home.address}/#/history/recording`);
  await visitor.click(".recording .object", "Heat pump");
  await visitor.waitFor('[data-output="temperature"]', "As the plugin suggests: Recorded");
  expect(await visitor.evaluate(`document.querySelectorAll(".opened select, .delete").length`)).toBe(0);
  await visitor.goTo(`${home.address}/#/history/policies`);
  await visitor.waitFor('[aria-label="Who decides"]', "An administrator can choose");
  expect(await visitor.evaluate(`document.querySelectorAll("[aria-label=Policies] button, [aria-label='Whole types'] select, [aria-label='Earlier history'] button").length`)).toBe(0);
});

test("on a phone nothing sticks out, and everything can be read and hit", async () => {
  await openAll();
  await page.resize(390, 844);
  const sideways = () => page.evaluate("document.documentElement.scrollWidth - innerWidth");
  await page.reload();
  await page.waitFor(".drawn path.line");
  expect(await sideways()).toBe(0);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
  await openPump();
  expect(await sideways()).toBe(0);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
  await goTo("/policies");
  await page.waitFor("dl", "Takes now");
  expect(await sideways()).toBe(0);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
});
