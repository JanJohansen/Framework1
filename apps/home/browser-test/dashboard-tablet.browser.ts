// @plugins dashboard, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Client } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// Dashboards on a screen that is touched: the cards show the same as where they were made, and full screen has all of the width.
let home: TestHome;
let page: Page;
let other: Client;

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  const input = (name: string, valueType: unknown) => ({ portType: "state", valueType, name });
  const ports = {
    on: input("On", "boolean@1"),
    level: input("Level", { type: "number@1", min: 0, max: 100 }),
    mode: input("Mode", { type: "string@1", choices: [{ value: "heat", name: "Heating" }, { value: "idle", name: "Idle" }] }),
    colour: input("Colour", "color@1"),
  };
  const values = { on: { value: true }, level: { value: 40 }, mode: { value: "heat" }, colour: { value: "#ff8800" } };
  other.announce("stove", {
    name: "Stove",
    type: ["device@1"],
    tags: { room: ["Cellar"] },
    definition: { inputs: ports, outputs: { ...ports, warm: input("Temperature", { type: "number@1", unit: "°C" }) }, calls: { clean: { name: "Clean" } } },
    inputs: values,
    outputs: { ...values, warm: { value: 21 } },
    onInput: { on() {}, level() {}, mode() {}, colour() {} },
    onCall: { clean() {} },
  } as never);
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
});
afterAll(() => home?.stop());

const stove = "test-administrator/stove";
const object = (key: string, x: number, y: number, height: number, ports: string[]) => ({ key, type: "object", object: stove, x, y, width: 10, height, ports });
const make = (screen: string, columns: number, cards: object[]) => other.call("dashboard/dashboards:calls.create", { name: screen, layout: { screen, columns, cards } } as never) as Promise<string>;
async function show(id: string, more = "") {
  await page.goTo(`${home.address}/#/${id}${more}`);
  await page.reload();
  await page.waitFor("[data-card] .port");
  await page.standStill();
}
/** Where everything on the cards is. */
const drawn = (): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll("[data-card] *")].filter((part) => part.checkVisibility() && part.getBoundingClientRect().width > 0).map((part) => { const { left, top, width, height } = part.getBoundingClientRect(); return part.tagName + "." + part.classList + " " + [left, top, width, height].map(Math.round).join(","); })`);
/** The rows that end below the place they are in. */
const cutOff = (): Promise<string[]> =>
  page.evaluate(`[...document.querySelectorAll("[data-card] .port")].filter((port) => port.getBoundingClientRect().bottom > port.closest(".ports").getBoundingClientRect().bottom + 1).map((port) => port.textContent.trim())`);
/** With its edges. */
const sheetWidth = () => page.evaluate(`Math.round(document.querySelector(".sheet").getBoundingClientRect().width)`);

test("in full screen, a dashboard has all of the width, whichever screen it is made for", async () => {
  const wide = 1600;
  await page.resize(wide, 900);
  for (const [screen, columns] of [["phone", 16], ["tablet", 32], ["computer", 48]] as const) {
    const id = await make(screen, columns, [object("a", 0, 0, 7, ["on", "warm"])]);
    await show(id, ":full");
    expect([screen, wide - (await sheetWidth()) <= 40]).toEqual([screen, true]);
  }
});

test("a card shows the same on a screen that is touched, and no row is cut off", async () => {
  await page.resize(1280, 800);
  // Each is as high as what is on it, when it is used with a mouse.
  const id = await make("tablet", 32, [
    object("rows", 0, 0, 10, ["on", "warm", "mode"]),
    object("slider", 10, 0, 10, ["level", "on"]),
    object("button", 20, 0, 3, ["clean"]),
    object("colour", 20, 3, 8, ["colour", "on"]),
    { key: "group", type: "group", x: 0, y: 12, width: 32, height: 12, find: { room: "Cellar" }, each: { width: 10, height: 10, ports: ["on", "warm", "mode"] } },
  ]);
  await show(id, ":full");
  const [withMouse, cutWithMouse] = [await drawn(), await cutOff()];
  expect(cutWithMouse).toEqual([]);
  await page.imitateTouch();
  await show(id, ":full");
  expect(await page.evaluate(`matchMedia("(pointer: coarse)").matches`)).toBe(true);
  expect(await cutOff()).toEqual([]);
  // The frame around the dashboard is larger there, so only how the parts lie to each other is the same.
  const relative = (parts: string[]) => {
    const placeOf = (part: string) => part.split(" ").at(-1)!.split(",").map(Number) as [number, number, number, number];
    const [left, top] = placeOf(parts[0]!);
    return parts.map((part) => { const [x, y, width, height] = placeOf(part); return `${part.split(" ").slice(0, -1).join(" ")} ${x - left},${y - top} ${width}x${height}`; });
  };
  expect(relative(await drawn())).toEqual(relative(withMouse));
});

test("a finger that moves sideways reads the graph of a flow all the way, and one that moves down scrolls", async () => {
  const flow = (await other.call("flow/engine:calls.create", { name: "Warmth" } as never)) as string;
  const nodes = [{ id: "stove", x: 0, y: 0, type: "object", object: stove }, { id: "graph", x: 300, y: 0, type: "flow.graph@1", settings: { seconds: "3600" }, name: "Graph" }];
  await other.call(`${flow}:calls.saveDraft` as never, { flowGraph: { nodes, links: [{ id: "l1", from: { node: "stove", port: "outputs.warm" }, to: { node: "graph", port: "inputs.value1" } }] } } as never);
  await other.call(`${flow}:calls.deploy` as never, {} as never);
  const id = await make("tablet", 32, [{ key: "graph", type: "object", object: `${flow}/graph`, x: 0, y: 0, width: 32, height: 20 }, object("low", 0, 80, 10, ["on"])]);
  await page.goTo(`${home.address}/#/${id}`);
  await page.reload();
  await page.imitateTouch();
  const plot = '[data-card="graph"] svg.plot';
  await page.waitFor(plot);
  await page.evaluate(`void (() => {
    window.read = [];
    const plot = document.querySelector('${plot}');
    new MutationObserver(() => { const line = plot.querySelector(".pointer"); window.read.push(line ? Math.round(line.x1.baseVal.value) : undefined); }).observe(plot, { subtree: true, childList: true, attributes: true, attributeFilter: ["x1"] });
  })()`);
  await page.dragFinger(plot, { x: 200, y: 6 });
  await page.standStill();
  const read = ((await page.evaluate("window.read")) as (number | null)[]).filter((place) => typeof place === "number");
  expect(Math.max(...read) - Math.min(...read)).toBeGreaterThan(180);
  // It is over when the finger is lifted.
  await page.waitUntilGone(`${plot} .pointer`);
  await page.dragFinger(plot, { x: 0, y: -150 });
  await page.waitUntil("the dashboard to scroll", `[...document.querySelectorAll("*")].some((part) => part.scrollTop > 50)`);
});
