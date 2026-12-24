import { afterAll, beforeAll, expect, test } from "bun:test";
import { light, type Client, type OwnedObject } from "@f1/sdk";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

// The owner is in this process, so the test can count what F1 asks of it. Each count is how often the owner started or stopped
// an on-demand value, and how many times F1 asked for one.
let home: TestHome;
let page: Page;
let other: Client;
let tide: OwnedObject;
let trafficStarts = 0;
let trafficStops = 0;
let pulseStarts = 0;
let pulseStops = 0;
let ticks = 0;

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  tide = other.announce("tide", {
    type: [light],
    name: "Tide lamp",
    // An on-demand value is marked here, so that F1 keeps it back until somebody follows it.
    outputs: { traffic: { onDemand: true }, _pulse: { onDemand: true } },
    definition: {
      outputs: {
        pressed: { portType: "event", valueType: "string@1", description: "When it is pressed" },
        traffic: { portType: "state", valueType: "string@1", description: "Counts while it is followed" },
        _pulse: { portType: "state", valueType: "string@1", description: "A debug value" },
      },
    },
    whileNeeded: {
      traffic: () => {
        trafficStarts++;
        const timer = setInterval(() => {
          ticks++;
          tide.patch({ outputs: { traffic: { value: `tick ${ticks}`, ts: Date.now() } } });
        }, 50);
        return () => {
          trafficStops++;
          clearInterval(timer);
        };
      },
      _pulse: () => {
        pulseStarts++;
        return () => {
          pulseStops++;
        };
      },
    },
  });
  other.announce("spare", { type: [light], name: "Spare lamp" });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Tide lamp");
});

afterAll(async () => {
  await home.stop();
});

/** Waits until a condition on the owner's side is true, since the test and the owner share one process. */
async function until(condition: () => boolean, what: string) {
  const deadline = Date.now() + 5000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
    await Bun.sleep(20);
  }
}

/** Emits an event until the page shows it, since F1 has to ask for events before the owner sends them. */
async function emitUntilShown(data: string) {
  const deadline = Date.now() + 5000;
  while (true) {
    tide.emit("pressed", data);
    await Bun.sleep(100);
    if ((await eventsShown()).includes(data)) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for the event ${data}`);
  }
}

const choose = (name: string) => page.click(".objects button", name);
/** The row of a port in a card, as a JavaScript expression for the page. */
const row = (name: string) => `[...document.querySelectorAll(".object .port")].find((port) => port.querySelector(".name").textContent === ${JSON.stringify(name)})`;
/** The latest event that is shown, and those before it. */
const eventsShown = (): Promise<string[]> => page.evaluate(`(() => { const port = ${row("Pressed")}; return [port.querySelector(".reading")?.textContent, ...[...port.querySelectorAll(".earlier .data")].map((value) => value.textContent)].filter(Boolean); })()`);
const panelText = (): Promise<string> => page.evaluate(`document.querySelector(".object")?.textContent.replace(/\\s+/g, " ").trim() ?? ""`);

test("an object that is opened shows its on-demand values as they change, without a button, and not its debug ports", async () => {
  await choose("Tide lamp");
  await page.waitFor(".object h2", "Tide lamp");
  await until(() => trafficStarts === 1, "the owner to start traffic");
  await page.waitFor(".object .reading", "tick");
  expect(await page.evaluate(`${row("Traffic")}.querySelector(".reading").textContent`)).toMatch(/^tick \d+$/);
  expect(await page.evaluate(`${row("Traffic")}.querySelector(".time").textContent`)).toBe("just now");
  expect(await page.evaluate(`document.querySelector(".object").textContent.includes("Follow")`)).toBe(false);
  expect(pulseStarts).toBe(0);
});

test("an event says that nothing has happened, and then shows the latest one with how long ago it was", async () => {
  await page.waitFor(".object .port", "nothing since you opened it");
  await emitUntilShown("one");
  expect(await page.evaluate(`${row("Pressed")}.querySelector(".value small").textContent`)).toBe("just now");
  expect(await page.evaluate(`${row("Pressed")}.querySelector(".earlier")`)).toBeNull();
});

test("the events before the latest one can be opened, the newest first, and the latest 100 are kept", async () => {
  tide.emit("pressed", "two");
  await page.waitFor(".object .earlier summary", "1 before it");
  expect(await eventsShown()).toEqual(["two", "one"]);
  expect(await page.evaluate(`document.querySelector(".object .earlier").open`)).toBe(false);
  await page.click(".object .earlier summary");
  await page.waitFor(".object .earlier[open] li", "one");
  for (let index = 0; index < 100; index++) {
    tide.emit("pressed", `press ${index}`);
    await Bun.sleep(2);
  }
  await page.waitFor(".object .reading", "press 99");
  expect((await eventsShown()).length).toBe(100);
});

test("the debug ports are in a part that is closed at first, and are followed only while it is open", async () => {
  expect(await page.evaluate(`document.querySelector(".object details.debug").open`)).toBe(false);
  expect(await page.evaluate(`[...document.querySelectorAll(".object section.card .name")].map((name) => name.textContent).includes("_pulse")`)).toBe(false);
  await page.click(".object details.debug summary", "Debug");
  await page.waitFor(".object details.debug", "_pulse");
  await until(() => pulseStarts === 1, "the owner to start the debug port");
  await page.click(".object details.debug summary", "Debug");
  await until(() => pulseStops === 1, "the owner to stop the debug port");
  expect(trafficStops).toBe(0);
});

test("choosing another object ends what was followed at the owner", async () => {
  await choose("Spare lamp");
  await page.waitFor(".object h2", "Spare lamp");
  // Without any debug port there is no Debug part at all.
  expect(await page.evaluate(`document.querySelector(".object details.debug")`)).toBeNull();
  await until(() => trafficStops === 1, "the owner to stop traffic after another object was chosen");
});

test("a value that the object no longer has is not followed, and is followed again when it is back", async () => {
  await choose("Tide lamp");
  await until(() => trafficStarts === 2, "the owner to start traffic again");
  tide.patch({ outputs: { traffic: null } });
  await page.waitFor(".object .port", "not there right now");
  tide.patch({ outputs: { traffic: { onDemand: true } } });
  await page.waitFor(".object .reading", "tick");
});

test("leaving the Explorer ends what the object follows at the owner", async () => {
  const [starts, stops] = [trafficStarts, trafficStops];
  await page.click("nav a", "Admin");
  await until(() => trafficStops > stops, "the owner to stop traffic after the view was left");
  expect(trafficStops).toBe(starts);
  expect(await panelText()).toBe("");
});
