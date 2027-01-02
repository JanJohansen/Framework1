// @plugins dashboard, flow, home-assistant
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { defineType, type Client, type LiveObject } from "@f1/sdk";
import type { Page } from "@f1/browser-test";
import { chooseFilter, settle, startTestHome, waitForEntries, type TestHome } from "./home.ts";

// Finding what is to be on a dashboard, graphs from flows, gauges, and the lines that show where screens end.
let home: TestHome;
let page: Page;
let other: Client;

const minute = 60_000;
const pump = "test-administrator/pump";
const state = (name: string, valueType: unknown) => ({ portType: "state", valueType, name, recording: true });

beforeAll(async () => {
  home = await startTestHome();
  other = await home.connectAdministrator();
  const now = Date.now();
  const announced = other.announce("pump", {
    name: "Heat pump",
    type: [defineType({ name: "test-administrator.pump@1", outputs: {} })],
    definition: { outputs: { temperature: state("Temperature", { type: "number@1", unit: "°C" }), running: state("Running", "boolean@1") }, calls: { defrost: { name: "Defrost" } } },
    outputs: { temperature: { value: 20, ts: now - 50 * minute }, running: { value: true, ts: now - 50 * minute } },
    onCall: { defrost: () => announced.patch({ outputs: { running: { value: false } } }) },
  } as never);
  await settle(other);
  announced.patch({ outputs: { temperature: { value: 24.5, ts: now - 30 * minute } } });
  page = await home.openAsAdministrator();
  // A page that has just come opens its first entry, which would replace an address that is given before that.
  await waitForEntries(page, 6);
});
afterAll(() => home.stop());
beforeEach(() => page.resize(1280, 900));

type Cards = { key: string; x: number; y: number; width: number; height: number; type: string }[];
const layoutNow = async (id: string) => ((await other.get(id)) as LiveObject).outputs.layout!.value as { screen: string; cards: Cards };
const make = (name: string, cards: object[], screen = "computer") => other.call("dashboard/dashboards:calls.create", { name, layout: { screen, cards } } as never) as Promise<string>;
async function goTo(path: string) {
  await page.goTo(`${home.address}/#/dashboard${path}`);
  await page.reload();
}
const untilHash = (wanted: string) => page.waitUntil(`the address ${wanted}`, `decodeURIComponent(location.hash) === ${JSON.stringify(wanted)}`);
const card = (key: string, more = "") => `[data-card="${key}"] ${more}`;

test("everything for a flow is found by the flow, and its graph is a graph on the dashboard too", async () => {
  const flow = (await other.call("flow/engine:calls.create", { name: "Warm water" } as never)) as string;
  const nodes = [{ id: "n1", x: 0, y: 0, object: pump }, { id: "n2", x: 300, y: 0, type: "flow.graph@1", settings: { seconds: "3600" }, name: "Warmth" }, { id: "n3", x: 0, y: 300, type: "flow.slider@1", settings: {}, name: "Wanted" }];
  const links = [{ id: "l1", from: { node: "n1", port: "outputs.temperature" }, to: { node: "n2", port: "inputs.value1" } }];
  await other.call(`${flow}:calls.saveDraft` as never, { flowGraph: { nodes, links } } as never);
  await other.call(`${flow}:calls.deploy` as never, {} as never);
  // With only one flow, there would be nothing to choose.
  const second = (await other.call("flow/engine:calls.create", { name: "Garden" } as never)) as string;
  await other.call(`${second}:calls.saveDraft` as never, { flowGraph: { nodes: [{ id: "n1", x: 0, y: 0, type: "flow.slider@1", settings: {}, name: "Watering" }], links: [] } } as never);
  await other.call(`${second}:calls.deploy` as never, {} as never);
  const board = await make("Water", []);
  await goTo(`/${board.split("/")[1]}`);
  await page.click(".toolbar button", "Edit");
  const listed = () => page.evaluate(`[...document.querySelectorAll(".picker .name span")].map((each) => each.textContent)`);
  await chooseFilter(page, ".picker", "Flow", "Warm water");
  await page.waitUntil("only what is in the flow", `document.querySelectorAll(".picker .name").length === 3`);
  expect(await listed()).toEqual(["Heat pump", "Wanted", "Warmth"].sort());
  await page.click(".picker .name", "Warmth");
  await page.waitFor(card("c1", "path.line"));
  await page.waitFor(card("c1", ".own-row"), "Heat pump, Temperature");
  await page.click('.picker [aria-label="Clear Flow"]');
  await chooseFilter(page, ".picker", "Room", "Living room");
  await page.waitUntilGone(".picker .name", "Heat pump");
  await page.waitFor(".picker .name", "Reading lamp");
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  await page.click(card("c1", ".name"));
  await untilHash(`#/flow/${flow.split("/")[1]}:selected=n2`);
});

test("a number can be a gauge, and a line shows where the screen ends while the dashboard is edited", async () => {
  const board = await make("Gauge", [{ key: "c1", x: 0, y: 0, width: 2, height: 2, type: "value", object: pump, output: "temperature" }]);
  await goTo(`/${board.split("/")[1]}`);
  await page.waitFor(card("c1", ".value"), "24.5");
  expect(await page.evaluate(`document.querySelectorAll(".end").length`)).toBe(0);
  await page.click(".toolbar button", "Edit");
  await page.waitFor(".end", "16:9, landscape");
  expect(await page.evaluate(`document.querySelectorAll(".end").length`)).toBe(1);
  await page.click(card("c1"));
  await page.choose('.right [aria-label="Shown as"]', "A gauge");
  await page.waitFor(card("c1", ".gauge .number"), "24.5");
  expect(await page.evaluate(`[...document.querySelectorAll(".right .limits input")].map(({ value }) => value)`)).toEqual(["0", "50"]);
  await page.type(".right .limits label:last-child input", "30");
  await page.waitFor(card("c1", ".gauge .limit:last-child"), "30");
  await page.click(".toolbar button", "Save");
  await page.waitFor(".toolbar button", "Edit");
  expect((await layoutNow(board)).cards[0]).toMatchObject({ gauge: { min: 0, max: 30 } });
});
