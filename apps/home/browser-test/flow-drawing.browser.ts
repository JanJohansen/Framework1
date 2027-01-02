// @plugins explorer, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, port, renameSelected, startFlowHome, type FlowHome } from "./flow-home.ts";

// A user makes a flow from nothing: a button on the wall switches a lamp, through a toggle. The tests build on each other, as a user does.
let flows: FlowHome;

beforeAll(async () => {
  flows = await startFlowHome();
});

afterAll(async () => {
  await flows.home.stop();
});

test("a new flow is made with a name, and is empty", async () => {
  const { page, create } = flows;
  await page.waitFor("p", "There are no flows yet");
  await create("Hall light");
  await page.waitFor("p", "Choose something under Blocks or Objects");
  expect(await page.evaluate("location.hash")).toBe("#/flow/hall-light");
});

test("blocks and objects are found by searching, and come into the flow graph with a click", async () => {
  const { page, placeOf, add } = flows;
  await page.click("[role=tab]", "Blocks");
  await page.waitFor(".group", "Logic");
  await page.click(".left-panel .entry", "Toggle");
  await page.waitFor(node("Toggle"));
  await add("Objects", "Wall button");
  await add("Objects", "Desk lamp");
  await page.waitFor(port("Desk lamp", "inputs.on"));
  await page.waitUntilGone(".left-panel .entry");
  await page.click("[role=tab]", "Blocks");
  // They are not on top of each other.
  const places = await Promise.all(["Toggle", "Wall button", "Desk lamp"].map((title) => placeOf(node(title))));
  expect(new Set(places.map(({ x, y }) => `${x} ${y}`)).size).toBe(3);
});

test("an object can also be dragged to where it shall be", async () => {
  const { page } = flows;
  // The browser gives a test no way to drag with the mouse from one element to another, so the page is told that it has happened.
  await page.evaluate(`(() => {
    const data = new DataTransfer();
    [...document.querySelectorAll(".left-panel .entry")].find((entry) => entry.textContent.includes("Delay")).dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: data }));
    const { left, top } = document.querySelector(".canvas").getBoundingClientRect();
    document.querySelector(".canvas").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data, clientX: left + 200, clientY: top + 600 }));
  })()`);
  await page.waitFor(node("Delay"));
  const { x, y } = await page.evaluate(`(() => { const [node, canvas] = [${JSON.stringify(node("Delay"))}, ".canvas"].map((each) => document.querySelector(each).getBoundingClientRect()); return { x: node.x + node.width / 2 - canvas.x, y: node.y + node.height / 2 - canvas.y }; })()`);
  expect([Math.abs(x - 200) <= 10, Math.abs(y - 600) <= 10]).toEqual([true, true]);
  await page.press("Delete");
  await page.waitUntilGone(node("Delay"));
});

test("a node is dragged to another place, and nothing else moves", async () => {
  const { page, placeOf } = flows;
  const [toggle, lamp] = [await placeOf(node("Toggle")), await placeOf(node("Desk lamp"))];
  await page.holdMouse(`${node("Desk lamp")} .head`);
  await page.moveMouse({ x: 60, y: 200 });
  await page.letGoOfMouse();
  await page.waitUntil("the node to be moved", `Math.abs(document.querySelector(${JSON.stringify(node("Desk lamp"))}).getBoundingClientRect().y - ${lamp.y + 200}) <= 5`);
  expect(await placeOf(node("Toggle"))).toEqual(toggle);
});

test("while a link is drawn, the ports that match light up, the others are dimmed, and one that does not match says why", async () => {
  const { page, count } = flows;
  await page.click("button", "Show all");
  await page.standStill();
  await page.holdMouse(port("Wall button", "outputs.held"));
  await page.moveMouse({ x: 30, y: 30 });
  await page.waitFor(`${port("Desk lamp", "inputs.on")}.matching`);
  expect(await count(`${port("Toggle", "inputs.on")}.matching`)).toBe(1);
  expect(await count(`${port("Desk lamp", "inputs.text")}.matching`)).toBe(0);
  expect(await count(`.dimmed ${port("Desk lamp", "inputs.text")}`) || (await count(`.dimmed [data-port="inputs.text"]`))).toBe(1);
  // One below it matches, and is near. It must not be taken instead, however small everything is.
  await page.turnWheel(".canvas", 500);
  await page.moveMouse(port("Desk lamp", "inputs.text"));
  await page.waitFor(".reason");
  const reason = await page.evaluate(`document.querySelector(".reason").textContent`);
  expect(reason).toBe("One is a boolean, and the other is a text");
  await page.letGoOfMouse();
  await page.waitUntilGone(".reason");
  expect(await count("[data-link]")).toBe(0);
});

test("a link is made by dragging in either direction, or with a click on each port", async () => {
  const { page, flowGraph, untilSaved, untilLinks, link } = flows;
  await link(port("Wall button", "outputs.pressed"), port("Toggle", "calls.toggle"));
  await untilLinks(1);
  await link(port("Desk lamp", "inputs.on"), port("Toggle", "outputs.on"));
  await untilLinks(2);
  await page.click(port("Desk lamp", "outputs.on"));
  await page.waitFor(`${port("Toggle", "inputs.on")}.matching`);
  await page.click(port("Toggle", "inputs.on"));
  await untilLinks(3);
  await untilSaved();
  expect((await flowGraph("draft")).links.map(({ from, to }) => [from, to])).toEqual([
    [{ node: "n2", port: "outputs.pressed" }, { node: "n1", port: "calls.toggle" }],
    [{ node: "n1", port: "outputs.on" }, { node: "n3", port: "inputs.on" }],
    [{ node: "n3", port: "outputs.on" }, { node: "n1", port: "inputs.on" }],
  ]);
});

test("nothing runs until it is deployed, and then the values are seen and a link lights up when it carries something", async () => {
  const { page, wall, button, asked, untilDeployed } = flows;
  button.emit("pressed");
  await wall.get("wall/lamp");
  expect(asked).toEqual([]);
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.waitFor(`${node("Toggle")} .output .value`, "false");
  button.emit("pressed");
  await page.waitFor("[data-link].lit");
  await page.waitFor(`${node("Toggle")} .output .value`, "true");
  await page.waitFor(`${node("Desk lamp")} .output .value`, "true");
  expect(asked.at(-1)).toBe(true);
  await page.waitUntilGone("[data-link].lit");
});

test("undo and redo go back and forth, and a removed node takes its links with it", async () => {
  const { page, untilLinks } = flows;
  await page.click(`${node("Toggle")} .head`);
  await page.press("Delete");
  await untilLinks(0);
  await page.press("z", "Control");
  await untilLinks(3);
  await page.press("y", "Control");
  await page.waitUntilGone(node("Toggle"));
  await page.click("button", "Undo");
  await page.waitFor(node("Toggle"));
});

test("several are selected by dragging with Shift, and are copied with the links between them", async () => {
  const { page, count } = flows;
  await page.click("button", "Show all");
  await page.standStill();
  // From the upper left corner of the flow graph, which is empty.
  await page.evaluate(`(() => {
    const canvas = document.querySelector(".canvas");
    const { left, top, right, bottom } = canvas.getBoundingClientRect();
    canvas.setPointerCapture = () => {};
    const tell = (type, clientX, clientY) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, button: 0, shiftKey: true, clientX, clientY }));
    tell("pointerdown", left + 3, top + 3);
    tell("pointermove", right - 3, bottom - 3);
    tell("pointerup", right - 3, bottom - 3);
    delete canvas.setPointerCapture;
  })()`);
  await page.waitFor("h2", "3 selected");
  await page.press("c", "Control");
  await page.press("v", "Control");
  await page.waitUntil("six nodes", `document.querySelectorAll("[data-node]").length === 6`);
  expect(await count("[data-link]")).toBe(6);
  await page.press("Delete");
  await page.waitUntil("three nodes", `document.querySelectorAll("[data-node]").length === 3`);
});

test("the flow graph is moved and zoomed, with the mouse and with the buttons, and Show all brings everything back", async () => {
  const { page } = flows;
  // Its label for screen readers has a number too.
  const untilZoom = (percent: number) => page.waitUntil(`a zoom of ${percent} %`, `document.querySelector(".percent").textContent.trim() === "${percent} %"`);
  await page.click("button", "Back to 100 %");
  await untilZoom(100);
  await page.click("button", "Zoom in");
  await untilZoom(125);
  await page.click("button", "Zoom out");
  await untilZoom(100);
  await page.turnWheel(".canvas", 300);
  await untilZoom(64);
  for (let turn = 0; turn < 4; turn++) await page.turnWheel(".canvas", 300);
  await untilZoom(20);
  await page.click("button", "Show all");
  await page.standStill();
  const outside = `[...document.querySelectorAll("[data-node]")].filter((node) => { const [inner, outer] = [node, document.querySelector(".canvas")].map((each) => each.getBoundingClientRect()); return inner.left < outer.left || inner.right > outer.right || inner.top < outer.top || inner.bottom > outer.bottom; }).length`;
  expect(await page.evaluate(outside)).toBe(0);
});

test("what was changed last is saved, also when the user goes somewhere else at once", async () => {
  const { page, untilDeployed } = flows;
  await page.click(`${node("Toggle")} .head`);
  await page.press("ArrowRight");
  await page.click("nav a", "Explorer");
  await page.waitUntilGone(".canvas");
  await page.click("nav a", "Flows");
  await page.waitFor(".toolbar .status", "Not deployed");
  await page.waitFor(".tree .name", "Changed");
  await page.waitFor(node("Toggle"));
  await page.click(".toolbar button", "Discard");
  await untilDeployed();
});

test("a flow is renamed, and removed after a question", async () => {
  const { page, wall } = flows;
  await page.click(`${node("Toggle")} .head`);
  await page.press("Escape");
  await renameSelected(page, "flow", "Hall");
  await page.waitFor("header h1, header .title, header", "Hall");
  await page.click(".details button", "Remove");
  await page.click(".details button", "Keep it");
  await page.click(".details button", "Remove");
  await page.click(".details button", "Remove it");
  await page.waitFor("p", "There are no flows yet");
  expect(Object.keys(await wall.get({ owner: "flow" })).sort()).toEqual(["flow/engine", "flow/engine/stopped-flows", "flow/mcp-tools"]);
});
