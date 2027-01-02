// @plugins explorer, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, openPanelTab, port, startFlowHome, type FlowHome } from "./flow-home.ts";

// What nodes look like: their size, a button, a slider and a graph. The tests build on each other, as a user does.
let flows: FlowHome;
/** Thermometers and a power meter. The first one is recorded. */
let sensors: { patch(change: object): void };

const state = (name: string, unit?: string, more = {}) => ({ portType: "state", name, valueType: { type: "number@1", ...(unit && { unit }) }, ...more });

beforeAll(async () => {
  flows = await startFlowHome();
  const ago = Date.now() - 30 * 60_000;
  const definition = { outputs: { inside: state("Inside", "°C", { recording: true }), outside: state("Outside", "°C"), power: state("Power", "W") } };
  sensors = flows.wall.announce("sensors", { type: ["sensors@1"], name: "Sensors", definition, outputs: { inside: { value: 20, ts: ago }, outside: { value: 4 }, power: { value: 150 } } } as never) as never;
  sensors.patch({ outputs: { inside: { value: 23.5, ts: ago + 15 * 60_000 } } });
  await flows.create("Hall light");
});

afterAll(async () => {
  await flows.home.stop();
});

const sizeOf = (title: string) => flows.page.evaluate(`(({ offsetWidth, offsetHeight }) => [offsetWidth, offsetHeight])(document.querySelector(${JSON.stringify(node(title))}))`) as Promise<[number, number]>;
const drag = async (selector: string, x: number, y: number) => {
  await flows.page.holdMouse(selector);
  await flows.page.moveMouse({ x, y });
  await flows.page.letGoOfMouse();
};
const untilAt100 = () => flows.page.click("button", "Back to 100 %");

test("every node is resized by its corner in steps of the grid, and a double click gives it its own size back", async () => {
  const { page, add, flowGraph, untilSaved } = flows;
  await add("Blocks", "Toggle");
  await page.waitFor(node("Toggle"));
  await untilAt100();
  const own = await sizeOf("Toggle");
  await drag(`${node("Toggle")} .corner`, 67, 48);
  expect(await sizeOf("Toggle")).toEqual([own[0] + 60, own[1] + 40]);
  // The links end at the new edge.
  const isAtEdge = `(() => { const [node, port] = [${JSON.stringify(node("Toggle"))}, ${JSON.stringify(port("Toggle", "outputs.on"))}].map((each) => document.querySelector(each).getBoundingClientRect()); return Math.abs(node.right - (port.left + port.width / 2)) < 1; })()`;
  expect(await page.evaluate(isAtEdge)).toBe(true);
  await untilSaved();
  expect((await flowGraph("draft")).nodes[0]).toMatchObject({ width: own[0] + 60, height: own[1] + 40 });
  await drag(`${node("Toggle")} .corner`, -400, -400);
  expect(await sizeOf("Toggle")).toEqual(own);
  await drag(`${node("Toggle")} .right`, 100, 60);
  expect(await sizeOf("Toggle")).toEqual([own[0] + 100, own[1]]);
  await page.doubleClick(`${node("Toggle")} .corner`);
  expect(await sizeOf("Toggle")).toEqual(own);
  // With the keys, and then it is one step to undo.
  await page.click(`${node("Toggle")} .head`);
  await page.press("ArrowRight", "Alt");
  expect(await sizeOf("Toggle")).toEqual([own[0] + 20, own[1]]);
  await page.press("z", "Control");
  expect(await sizeOf("Toggle")).toEqual(own);
  await page.press("Delete");
  await page.waitUntilGone(node("Toggle"));
});

test("a button is the whole node with its two outputs, and turns a lamp on when the flow is deployed", async () => {
  const { page, add, asked, count, link, untilDeployed } = flows;
  await add("Objects", "Desk lamp");
  await drag(`${node("Desk lamp")} .head`, 0, 200);
  await add("Blocks", "Button");
  await page.waitFor(`${node("Button")} .press[disabled]`, "Not deployed");
  expect([await count(`${node("Button")} .head`), await count(`${node("Button")} [data-port]`)]).toEqual([0, 2]);
  // Their marks are at the edge, where a link ends.
  const distance = `(() => { const [node, port] = [${JSON.stringify(node("Button"))}, ${JSON.stringify(port("Button", "outputs.pressed"))}].map((each) => document.querySelector(each).getBoundingClientRect()); return Math.abs(node.right - (port.left + port.width / 2)); })()`;
  expect(await page.evaluate(distance)).toBeLessThan(1);
  await link(port("Button", "outputs.clicked"), port("Desk lamp", "inputs.on"));
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.waitUntilGone(`${node("Button")} .press[disabled]`);
  await page.click(`${node("Button")} .press`);
  await page.waitFor(`${node("Desk lamp")} .output .value`, "true");
  expect(asked).toEqual([true]);
});

test("a button is pressed for as long as it is held", async () => {
  const { page, asked, wall } = flows;
  const id = Object.values(await wall.get({ type: "flow.button@2" }))[0]!.id;
  const pressed = wall.subscribe(`${id}:outputs.pressed.value`);
  const seen: unknown[] = [];
  await pressed.ready;
  while (pressed.data !== false) await Bun.sleep(5);
  pressed.onChange((value) => seen.push(value));
  await page.holdMouse(`${node("Button")} .press`);
  while (seen.length < 1) await Bun.sleep(5);
  expect(seen).toEqual([true]);
  await page.letGoOfMouse();
  while (seen.length < 2) await Bun.sleep(5);
  // The click that the browser sends then does not press it once more.
  await page.standStill();
  await wall.get("wall/lamp");
  expect(seen).toEqual([true, false]);
  expect(asked.splice(1)).toEqual([true]);
});

test("dragging the button moves it and does not press it, and a click also selects it", async () => {
  const { page, asked, placeOf, wall } = flows;
  const before = await placeOf(node("Button"));
  await drag(`${node("Button")} .press`, -100, -60);
  const after = await placeOf(node("Button"));
  expect([after.x - before.x, after.y - before.y]).toEqual([-100, -60]);
  await wall.get("wall/lamp");
  expect(asked).toEqual([true]);
  await page.waitFor(".details h2", "Button");
});

test("with the default UI, the input that the button hides is there, and it is saved", async () => {
  const { page, count } = flows;
  await openPanelTab(page, "Node");
  await page.choose("#node-look", "Default UI");
  await page.waitFor(port("Button", "calls.press"));
  await page.waitFor(`${node("Button")} .head`);
  await page.choose("#node-look", "Button");
  await page.waitFor(`${node("Button")} .press`);
  expect(await count(port("Button", "calls.press"))).toBe(0);
});

test("a slider has a heading and no inputs, and sends what it is moved to", async () => {
  const { page, add, count, untilDeployed, wall } = flows;
  await add("Blocks", "Slider");
  await page.waitFor(`${node("Slider")} .head`);
  expect(await count(`${node("Slider")} [data-port]`)).toBe(1);
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.waitFor(`${node("Slider")} .value`, "0");
  const before = await flows.placeOf(node("Slider"));
  await page.drag(`${node("Slider")} input[type=range]`, 30);
  const id = Object.values(await wall.get({ type: "flow.slider@1" }))[0]!.id;
  await page.waitUntil("the slider to be moved", `Number(document.querySelector(${JSON.stringify(`${node("Slider")} input`)}).value) > 0`);
  while (Number(((await wall.get(`${id}:outputs.value`)) as { value: number }).value) === 0) await Bun.sleep(10);
  expect(await flows.placeOf(node("Slider"))).toEqual(before);
  // The number is typed instead, after a click on it.
  await page.click(`${node("Slider")} .value`);
  await page.waitFor(`${node("Slider")} input[type=number]`);
  await page.insert("42");
  await page.press("Enter");
  await page.waitFor(`${node("Slider")} .value`, "42");
  while (Number(((await wall.get(`${id}:outputs.value`)) as { value: number }).value) !== 42) await Bun.sleep(10);
});

test("on a phone, where the flow cannot be changed, the button works and nothing can be resized", async () => {
  const { page, asked, count } = flows;
  await page.resize(390, 844);
  await page.waitUntilGone(`${node("Button")} .corner`);
  await page.click("button", "Show all");
  await page.standStill();
  await page.click(`${node("Button")} .press`);
  while (asked.length < 2) await Bun.sleep(10);
  expect(await count(`${node("Slider")} input:enabled`)).toBe(1);
  await page.resize(1440, 860);
  await page.waitFor(`${node("Button")} .corner`);
});

test("a graph shows what was recorded as soon as it is linked, and what happens after", async () => {
  const { page, add, link, count, untilLinks } = flows;
  await page.click(".canvas");
  await page.press("a", "Control");
  await page.press("Delete");
  await untilLinks(0);
  await add("Objects", "Sensors");
  await add("Blocks", "Graph");
  await page.waitFor(`${node("Graph")} .empty`, "Link a number or a boolean");
  await untilAt100();
  await drag(`${node("Graph")} .head`, 300, 0);
  await page.click(`button`, "Show all");
  await page.standStill();
  expect(await count(`${node("Graph")} [data-port]`)).toBe(1);
  await link(port("Sensors", "outputs.inside"), port("Graph", "inputs.value1"));
  await page.waitFor(`${node("Graph")} .plot .line`);
  // The input is taken, so there is another one.
  await page.waitFor(port("Graph", "inputs.value2"));
  expect(await count(`${node("Graph")} [data-port]`)).toBe(2);
  await page.waitFor(`${node("Graph")} .row`, "Sensors, Inside");
  await page.waitFor(`${node("Graph")} .value`, "23.5 °C");
  // Two values have been recorded, so the line has a step.
  expect(await page.evaluate(`document.querySelector(${JSON.stringify(`${node("Graph")} .plot .line`)}).getBBox().height`)).toBeGreaterThan(5);
  sensors.patch({ outputs: { inside: { value: 25 } } });
  await page.waitFor(`${node("Graph")} .value`, "25 °C");
  expect(await count(`${node("Graph")} [data-unit]`)).toBe(1);
});

test("another unit has a plot of its own, a boolean is a band, and a text cannot be linked", async () => {
  const { page, add, link, count, untilLinks } = flows;
  await link(port("Sensors", "outputs.outside"), port("Graph", "inputs.value2"));
  await link(port("Sensors", "outputs.power"), port("Graph", "inputs.value3"));
  await page.waitUntil("two plots", `document.querySelectorAll(${JSON.stringify(`${node("Graph")} [data-unit]`)}).length === 2`);
  expect(await count(`${node("Graph")} [data-unit="°C"] [data-value]`)).toBe(2);
  await add("Blocks", "Script");
  await page.click("button", "Show all");
  await page.standStill();
  await add("Objects", "Wall button");
  await page.click("button", "Show all");
  await page.standStill();
  await untilLinks(3);
  await link(port("Wall button", "outputs.held"), port("Graph", "inputs.value4"));
  await untilLinks(4);
  await page.holdMouse(port("Script", "outputs.log"));
  await page.moveMouse(port("Graph", "inputs.value4"));
  await page.waitFor(".reason", "only numbers and booleans");
  await page.letGoOfMouse();
  await untilLinks(4);
});

test("pointing at the graph tells what the values were, and the panel what is recorded", async () => {
  const { page } = flows;
  await page.click(`${node("Graph")} .head`);
  await page.waitFor("[aria-label='What it shows'] .source", "Not recorded");
  await page.waitFor("[aria-label='What it shows'] small", "Recorded");
  await page.moveMouse(`${node("Graph")} .plot`);
  await page.waitFor(`${node("Graph")} .pointer`);
  // Half an hour ago, it was 20 until 15 minutes ago.
  await page.waitFor(`${node("Graph")} .value`, "20 °C");
  await page.moveMouse(".details");
  await page.waitUntilGone(`${node("Graph")} .pointer`);
});

test("nothing went wrong on the page", () => {
  expect(flows.page.problems).toEqual([]);
});
