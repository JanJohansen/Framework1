// @plugins explorer
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import { switchable } from "@home/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, type TestHome } from "./home.ts";

// The panel sets an input and runs a call, from controls that fit their types. Nothing is sent before a control is used, and what the
// owner answers is shown next to the control: the result of the call.
let home: TestHome;
let page: Page;
let owner: Client;

beforeAll(async () => {
  home = await startTestHome();
  owner = await home.connectAdministrator();
  owner.announce("desk", {
    type: [switchable],
    name: "Desk lamp",
    onInput: { on: () => {} },
    onCall: { greet: async ({ name, times }: { name: string; times?: number }) => `hello ${name}${times ? ` ${times} times` : ""}` },
  });
  await owner.patch("test-administrator/desk", {
    definition: {
      calls: {
        greet: {
          arguments: { name: { valueType: "string@1" }, times: { valueType: "number@1", optional: true } },
          result: "string@1",
        },
      },
    },
  });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await page.waitFor(".objects", "Desk lamp");
  await page.click(".objects button", "Desk lamp");
  await page.waitFor('.object .port button', "Run Greet");
});

afterAll(async () => {
  await home.stop();
});

test("a call has a field for each argument, and nothing is run while a required one is missing", async () => {
  await page.waitFor(".object", "Greet");
  await page.click(".object button", "Run Greet");
  await page.waitFor(".object", "is required");
  expect(await page.evaluate(`document.querySelector('.object [role="status"]')`)).toBeNull();
});

const boxOf = (selector: string) => page.evaluate(`(({ left, right, top, bottom }) => ({ left, right, top, bottom }))(document.querySelector('${selector}').getBoundingClientRect())`) as Promise<Record<"left" | "right" | "top" | "bottom", number>>;

test("the arguments of a call are beside its name, and the button is after them. In a narrow panel, they are below it", async () => {
  const [name, times, run] = [await boxOf("#call-greet-name"), await boxOf("#call-greet-times"), await boxOf('[aria-label="Run Greet"]')];
  const call = await boxOf(".port:has(.arguments) .what");
  expect(call.right).toBeLessThanOrEqual(name.left);
  expect(name.right).toBeLessThan(times.left);
  expect(times.right).toBeLessThan(run.left);
  expect(run.left - times.right).toBeLessThan(80);
  await page.resize(390, 900);
  const narrow = [await boxOf(".port:has(.arguments) .what"), await boxOf("#call-greet-name"), await boxOf('[aria-label="Run Greet"]')];
  expect(narrow[0]!.bottom).toBeLessThanOrEqual(narrow[1]!.top);
  expect(narrow[2]!.right).toBeLessThanOrEqual(390);
  await page.resize(1280, 900);
});

test("a call that is run shows the result of the owner, below it", async () => {
  await page.type("#call-greet-name", "hall");
  await page.click(".object button", "Run Greet");
  await page.waitFor(".object", "Result: hello hall");
});

test("an input is set with its switch as soon as it is switched, and the owner has the value", async () => {
  await page.click(".object [role=switch]", "On");
  await page.waitUntil("the input is set", `document.querySelector('#input-on').getAttribute("aria-checked") === "true"`);
  expect(await owner.get("test-administrator/desk:inputs")).toMatchObject({ on: { value: true } });
});

const attribute = (selector: string, name: string) => `document.querySelector('${selector}')?.getAttribute("${name}")`;

test("a control shows how the object is, follows it when it changes, and has the name that the object gives it", async () => {
  const [glow, wait] = [{ portType: "state", valueType: "rgb-color@1", name: "Colour" }, { portType: "state", valueType: { type: "number@1", min: 0, max: 86400 }, name: "Time to wait" }] as const;
  const lamp = owner.announce("shelf", {
    type: [switchable],
    name: "Shelf lamp",
    definition: { inputs: { glow, wait }, outputs: { glow, wait }, calls: { find: { name: "Identify" } } },
    onInput: { on: () => {} },
    onCall: { find: () => {} },
    outputs: { on: { value: true }, glow: { value: { red: 255, green: 0, blue: 10 } }, wait: { value: 90 } },
  } as never);
  await page.click(".objects button", "Shelf lamp");
  await page.waitFor(".object", "Time to wait");
  // Nobody has set any of them.
  await page.waitUntil("the switch shows that the lamp is on", `${attribute("#input-on", "aria-checked")} === "true"`);
  expect(await page.evaluate(`document.querySelector("#input-glow").ariaLabel`)).toBe("Colour: #ff000a");
  // A slider could not hit a value among so many.
  expect(await page.evaluate(`[document.querySelector("#input-wait").type, document.querySelector("#input-wait").value]`)).toEqual(["number", "90"]);

  // On the wall, after somebody has asked for something here.
  await owner.patch("test-administrator/shelf", { inputs: { on: { value: true } } });
  await Bun.sleep(5);
  (lamp as { patch(changes: object): void }).patch({ outputs: { on: { value: false } } });
  await page.waitUntil("the switch follows the lamp", `${attribute("#input-on", "aria-checked")} === "false"`);

  // Without contact, nothing can be used.
  (lamp as { patch(changes: object): void }).patch({ inputs: { on: null }, calls: { find: null } });
  await page.waitUntil("neither can be used", `document.querySelector("#input-on").disabled && document.querySelector('[aria-label="Run Identify"]').disabled`);
});

test("a slider and a colour are sent once when the user stops, and not for every step on the way", async () => {
  const asked: unknown[] = [];
  /** What the lamp does by itself. */
  const patch = (changes: object) => (strip as { patch(changes: object): void }).patch(changes);
  const [level, glow] = [{ portType: "state", valueType: { type: "number@1", min: 0, max: 100, unit: "%" }, name: "Level", description: "How much light it gives" }, { portType: "state", valueType: "rgb-color@1", name: "Colour" }] as const;
  const strip = owner.announce("strip", {
    type: [switchable],
    name: "Strip lamp",
    definition: { inputs: { level, glow }, outputs: { glow } },
    onInput: { on: () => {}, level: (value: unknown) => void asked.push(value), glow: (value: unknown) => void asked.push(value) },
  } as never);
  await page.click(".objects button", "Strip lamp");
  // Nothing is known about it yet, and the controls say so.
  await page.waitFor(".object .slider", "not set yet");
  await page.waitFor("#input-glow", "not set yet");

  const stopMoving = await page.holdTimers(400);
  await page.evaluate(`document.querySelector("#input-level").focus()`);
  for (let step = 0; step < 3; step++) await page.press("ArrowRight");
  await page.waitFor(".object .slider .value", "3%");
  expect(asked).toEqual([]);
  await stopMoving();
  while (asked.length === 0) await Bun.sleep(5);
  expect(asked).toEqual([3]);

  await page.click("#input-glow");
  await page.click(".color button", "Red");
  await stopMoving();
  await page.waitUntil("the colour that was chosen", `document.querySelector("#input-glow").ariaLabel === "Colour: #ff3b30"`);
  await page.drag(".color .field", 60);
  await stopMoving();
  while (asked.length < 3) await Bun.sleep(5);
  expect(asked[1]).toEqual({ red: 255, green: 59, blue: 48 });
  // The middle of the field is a light cyan, and 60 pixels further it is a light violet. How much red it has depends on the width of the field.
  const violet = asked[2] as { red: number; green: number; blue: number };
  expect(violet).toMatchObject({ green: 128, blue: 255 });
  expect(violet.red).toBeGreaterThan(128);

  // The lamp changes its colour by itself, while the user is still choosing one with the arrow keys.
  await page.evaluate(`document.querySelector(".color .field").focus()`);
  await page.press("ArrowRight");
  const chosen = await page.evaluate(`document.querySelector("#input-glow").ariaLabel`);
  patch({ outputs: { glow: { value: { red: 255, green: 0, blue: 0 }, ts: Date.now() + 1000 } } });
  await stopMoving();
  while (asked.length < 4) await Bun.sleep(5);
  const { red, green, blue } = asked[3] as { red: number; green: number; blue: number };
  expect(`Colour: #${[red, green, blue].map((part) => part.toString(16).padStart(2, "0")).join("")}`).toBe(chosen);
  await page.press("Escape");
  expect(await page.evaluate(`document.querySelector(".color").open`)).toBe(false);
});

test("a description is shown when its name has the focus, so that it does not need a mouse", async () => {
  const isShown = () => page.evaluate(`[...document.querySelectorAll(".object [role=tooltip]")].filter((part) => part.checkVisibility()).map((part) => part.textContent)`);
  expect(await isShown()).toEqual([]);
  await page.evaluate(`[...document.querySelectorAll(".object .name")].find((name) => name.textContent === "Level").focus()`);
  expect(await isShown()).toEqual(["How much light it gives"]);
});

test("a text shows what somebody else has set, unless the user is typing in it", async () => {
  owner.announce("sign", { type: [switchable], name: "Sign", definition: { inputs: { text: { portType: "state", valueType: "string@1" } } }, onInput: { on: () => {}, text: () => {} } } as never);
  const other = await home.connectAdministrator("another-administrator");
  await page.click(".objects button", "Sign");
  await page.waitFor(".object h2", "Sign");
  const type = (text: string) => page.evaluate(`(() => { const box = document.querySelector("#input-text"); box.value = ${JSON.stringify(text)}; box.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  const shows = (text: string) => page.waitUntil(`the box shows ${text}`, `document.querySelector("#input-text")?.value === ${JSON.stringify(text)}`);
  await shows("");
  await type("hello");
  await page.click(".object button", "Set");
  while ((await owner.get("test-administrator/sign:inputs.text.value").catch(() => undefined)) !== "hello") await Bun.sleep(5);
  await page.waitUntil("it is sent", `document.querySelector("#input-text").value === "hello"`);
  await other.patch("test-administrator/sign", { inputs: { text: { value: "bye" } } });
  await shows("bye");
  await type("half of a");
  await other.patch("test-administrator/sign", { inputs: { text: { value: "third" } } });
  await Bun.sleep(100);
  await shows("half of a");
});
