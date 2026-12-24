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
  await page.waitFor("main tbody", "Tide lamp");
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

/** Emits an event until the panel lists it, since F1 has to ask for events before the owner sends them. */
async function emitUntilShown(data: string) {
  const deadline = Date.now() + 5000;
  while (true) {
    tide.emit("pressed", data);
    await Bun.sleep(100);
    const shown = await page.evaluate(`[...document.querySelectorAll("aside.right .events li .value")].map((value) => value.textContent)`);
    if (shown.includes(data)) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for the event ${data}`);
  }
}

/** Clicks the button with the given text in the row of a port of the panel. */
const clickIn = (name: string, label: string) =>
  page.evaluate(
    `(() => {
      const row = [...document.querySelectorAll("aside.right .ports li")].find((item) => item.querySelector(".name")?.textContent === ${JSON.stringify(name)});
      [...row.querySelectorAll("button")].find((button) => button.textContent === ${JSON.stringify(label)}).click();
    })()`,
  );

const choose = (name: string) => page.click("main tbody button", name);
/** Whether the output of a line in the panel has its Follow button in the place of its value. */
const followOffered = (name: string) =>
  `[...document.querySelectorAll("aside.right .ports > li")].some((port) => port.querySelector(".name")?.textContent.trim() === ${JSON.stringify(name)} && [...port.querySelectorAll("button")].some((button) => button.textContent.trim() === "Follow"))`;
const panelText = (): Promise<string> => page.evaluate(`document.querySelector("aside.right")?.textContent.replace(/\\s+/g, " ").trim() ?? ""`);

test("selecting an object starts nothing: the events and on-demand values wait for Follow", async () => {
  await choose("Tide lamp");
  await page.waitFor("aside.right h2", "Tide lamp");
  await page.waitFor("aside.right", "Follow");
  // The debug port has a button too, but its section is closed, so only the two outputs count here.
  expect(await page.evaluate(`[...document.querySelectorAll("aside.right .ports button")].filter((button) => !button.closest("details.debug") && button.textContent.trim() === "Follow").length`)).toBe(2);
  expect(trafficStarts).toBe(0);
  expect(pulseStarts).toBe(0);
});

test("the debug ports are in a section that is closed at first", async () => {
  expect(await page.evaluate(`document.querySelector("aside.right details.debug").open`)).toBe(false);
  expect(await page.evaluate(`document.querySelector("aside.right details.debug summary").textContent`)).toBe("Debug");
  expect(await page.evaluate(`[...document.querySelectorAll("aside.right .ports .name")].filter((name) => !name.closest("details.debug")).map((name) => name.textContent).includes("_pulse")`)).toBe(false);
  expect(await page.evaluate(`document.querySelector("aside.right details.debug").textContent.includes("_pulse")`)).toBe(true);
});

test("Follow starts an on-demand value, which shows as it changes, and Stop following ends it at the owner", async () => {
  await clickIn("Traffic", "Follow");
  await until(() => trafficStarts === 1, "the owner to start traffic");
  await page.waitFor("aside.right", "tick");
  await clickIn("Traffic", "Stop following");
  await until(() => trafficStops === 1, "the owner to stop traffic");
  await page.waitUntil("Follow is offered for Traffic again", followOffered("Traffic"));
});

test("Follow on an event lists its latest events, the newest first, with their times", async () => {
  await clickIn("Pressed", "Follow");
  await page.waitFor("aside.right", "No event yet");
  // The owner sends an event only once F1 has asked for it, which takes a moment after Follow, so emit until the first one arrives.
  await emitUntilShown("one");
  tide.emit("pressed", "two");
  await page.waitFor("aside.right .events", "two");
  const shown = await page.evaluate(`[...document.querySelectorAll("aside.right .events li .value")].map((value) => value.textContent)`);
  expect(shown).toEqual(["two", "one"]);
  expect(await page.evaluate(`document.querySelectorAll("aside.right .events li .time").length`)).toBe(2);
});

test("an event keeps only its latest 100 events", async () => {
  for (let index = 0; index < 100; index++) {
    tide.emit("pressed", `press ${index}`);
    await Bun.sleep(2);
  }
  await page.waitUntil("100 events", `document.querySelectorAll("aside.right .events li .value").length === 100`);
  expect(await page.evaluate(`document.querySelector("aside.right .events li .value").textContent`)).toBe("press 99");
});

test("Stop following on an event ends it, and the next event is not listed", async () => {
  await clickIn("Pressed", "Stop following");
  await page.waitUntil("Follow is offered for Pressed again", followOffered("Pressed"));
  expect(await page.evaluate(`document.querySelectorAll("aside.right .events").length`)).toBe(0);
});

test("choosing another object ends what was followed at the owner", async () => {
  await clickIn("Traffic", "Follow");
  await until(() => trafficStarts === 2, "the owner to start traffic again");
  await choose("Spare lamp");
  await page.waitFor("aside.right h2", "Spare lamp");
  // Without any debug port there is no Debug section at all.
  expect(await page.evaluate(`document.querySelector("aside.right details.debug")`)).toBeNull();
  await until(() => trafficStops === 2, "the owner to stop traffic after another object was chosen");
});

test("a debug port is followed like any other on-demand value", async () => {
  await choose("Tide lamp");
  await page.waitFor("aside.right h2", "Tide lamp");
  await page.click("aside.right details.debug summary", "Debug");
  await page.waitFor("aside.right details.debug", "_pulse");
  await clickIn("_pulse", "Follow");
  await until(() => pulseStarts === 1, "the owner to start the debug port");
  await clickIn("_pulse", "Stop following");
  await until(() => pulseStops === 1, "the owner to stop the debug port");
});

test("leaving the Explorer ends what the panel follows at the owner", async () => {
  await choose("Tide lamp");
  await page.waitFor("aside.right h2", "Tide lamp");
  await clickIn("Traffic", "Follow");
  await until(() => trafficStarts === 3, "the owner to start traffic for the third time");
  await page.click("nav a", "Admin");
  await until(() => trafficStops === 3, "the owner to stop traffic after the view was left");
  expect(await panelText()).toBe("");
});
