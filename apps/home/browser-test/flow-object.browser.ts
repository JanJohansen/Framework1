// @plugins explorer, flow, history
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { writePlugin } from "@f1/server/testing";
import { node, openPanelTab, port, shownBox, startFlowHome, type FlowHome } from "./flow-home.ts";

// The object behind a node, as the Explorer shows it, in the panel of the flow editor. The tests build on each other, as a user does.

/** In this repo, so that the plugin can use the SDKs. Git ignores it. */
const folder = `${import.meta.dir}/../dist/object-in-flow-${crypto.randomUUID()}`;
let flows: FlowHome;
const part = ".details [role=tabpanel]";

/** A look for the thermometer in the Explorer, whose styles would ruin both the flow editor and the Explorer. */
const look = `<script setup lang="ts">
import { ObjectTemplate } from "@f1/explorer-sdk";
defineProps<{ id: string }>();
</script>
<template><ObjectTemplate><template #control="{ object }"><b class="own-top">Look of {{ object.name }}</b></template></ObjectTemplate></template>
<style>* { letter-spacing: 3px; }</style>
`;

beforeAll(async () => {
  const entry = `import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { ObjectTemplate } from "@f1/explorer-sdk";
import View from "./View.vue";
export default definePluginUi({ fills: [fillTemplate(ObjectTemplate, { type: "thermometer@1", title: "Warm", component: View })] });
`;
  flows = await startFlowHome({ plugins: [await writePlugin(folder, "warm", { "View.vue": look, "index.ts": entry })] });
  const warmth = { portType: "state", name: "Warmth", valueType: { type: "number@1", unit: "°C" }, recording: true };
  flows.wall.announce("thermometer", { type: ["thermometer@1"], name: "Thermometer", tags: { near: ["wall/lamp"] }, definition: { outputs: { warmth } }, outputs: { warmth: { value: 21 } } } as never);
  const nodes = [
    { id: "n1", x: 0, y: 0, object: "wall/lamp", name: "Desk lamp" },
    { id: "n2", x: 330, y: 0, object: "wall/thermometer", name: "Thermometer" },
    { id: "n3", x: 0, y: 330, type: "flow.toggle@1", settings: {} },
  ];
  const flow = await flows.wall.call("flow/engine:calls.create", { name: "Hall light" });
  await flows.wall.call(`${flow}:calls.saveDraft`, { drawing: { nodes, links: [] } });
  await flows.wall.call(`${flow}:calls.deploy`);
  // The lamp is also in another flow, with a link far from where the drawing begins.
  const other = await flows.wall.call("flow/engine:calls.create", { name: "Night" });
  const linked = [
    { id: "far", x: 0, y: 0, type: "flow.toggle@1", settings: {} },
    { id: "from", x: 3000, y: 2000, type: "flow.toggle@1", settings: {}, name: "At night" },
    { id: "to", x: 3400, y: 2000, object: "wall/lamp", name: "Desk lamp" },
  ];
  await flows.wall.call(`${other}:calls.saveDraft`, { drawing: { nodes: linked, links: [{ id: "l1", from: { node: "from", port: "outputs.on" }, to: { node: "to", port: "inputs.b" } }] } });
  await flows.wall.call(`${other}:calls.deploy`);
  await flows.page.click(".tree .name", "Hall light");
  await flows.page.waitFor(node("Thermometer"));
});

afterAll(async () => {
  try {
    await flows?.home.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("a device has the ports of its object, as in the Explorer, and what the node shows and the rest in tabs of their own", async () => {
  const { page, count } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  await page.waitFor(`${part} .port [role=switch]`);
  await page.waitFor(`${part} .hint`, "at once");
  expect(await page.evaluate(`[...document.querySelectorAll(".details [role=tab]")].map((tab) => tab.textContent)`)).toEqual(["Control", "Node", "About"]);
  // The name is there once, and there is nothing to go back to.
  expect(await page.evaluate(`[...document.querySelectorAll("aside.right h2")].map((heading) => heading.textContent)`)).toEqual(["Desk lamp"]);
  expect(await count("aside.right > header")).toBe(0);
  expect(await count(`${part} .back`)).toBe(0);
  await openPanelTab(page, "About");
  for (const title of ["Facts", "User tags", "Links to it"]) await page.waitFor(`${part} section[aria-label="${title}"]`);
  // They are about F1, and only in the Explorer itself.
  for (const title of ["Subscribers", "Recording"]) expect(await count(`${part} section[aria-label="${title}"]`)).toBe(0);
  expect(await count(`${part} [role=table]`)).toBe(0);
  // It is no wider than the panel.
  const tooWide = () => page.evaluate(`(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)(document.querySelector(".details").parentElement)`);
  expect(await tooWide()).toBe(0);
  await openPanelTab(page, "Control");
  await page.waitFor(`${part} .port [role=switch]`);
  expect(await tooWide()).toBe(0);
});

test("nothing is written where there is no input or no output", async () => {
  const cells = await flows.page.evaluate(`[...document.querySelectorAll("${part} .port")].map((row) => [row.querySelector(".name").textContent, row.querySelector(".in").textContent.trim(), row.querySelector(".out").textContent.trim()])`);
  expect(cells.find(([name]: string[]) => name === "On")).toEqual(["On", expect.stringMatching(/./), expect.stringMatching(/./)]);
  expect(cells.find(([name]: string[]) => name === "A")).toEqual(["A", expect.stringMatching(/./), ""]);
});

test("a lamp is turned on from there at once, without changing the drawing", async () => {
  const { page, asked } = flows;
  await page.click(`${part} .port [role=switch]`);
  await page.waitFor(`${node("Desk lamp")} .output .value`, "true");
  expect(asked).toEqual([true]);
  await page.waitFor(".toolbar .status", "Deployed");
});

test("the keys of the drawing do nothing while something in the object has the focus", async () => {
  const { page, count } = flows;
  await page.evaluate(`document.querySelector("${part} .port [role=switch]").focus()`);
  for (const key of ["Delete", "ArrowRight"] as const) await page.press(key);
  await page.waitFor(".toolbar .status", "Deployed");
  expect(await count("[data-node]")).toBe(3);
});

test("the next object has the same tab open, with the look that a plugin has made, and the styles of all three stay apart", async () => {
  const { page } = flows;
  await page.click(`${node("Thermometer")} .head`);
  await page.waitFor(`${part} .own-top`, "Look of Thermometer");
  const spacing = (selector: string) => page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).letterSpacing`);
  expect(await spacing(`${part} .own-top`)).toBe("3px");
  for (const selector of [".details h2", `${part} .hint`, `${node("Thermometer")} .head`]) expect(await spacing(selector)).not.toBe("3px");
  await page.click(`${part} .look button`, "generic");
  await page.waitUntilGone(`${part} .own-top`);
});

test("the history opens over the flow, and closing it leaves the flow as it was", async () => {
  const { page } = flows;
  const address = await page.evaluate("location.hash");
  await page.click(`${part} .port .out button`, "21");
  await page.waitFor("dialog[open] h2", "Warmth");
  await page.click("dialog[open] .ranges button", "Week");
  await page.waitFor("dialog[open] .ranges [aria-pressed=true]", "Week");
  expect(await page.evaluate("location.hash")).toBe(address);
  await page.click("dialog[open] .close");
  await page.waitUntilGone("dialog[open]");
  await page.waitFor(node("Thermometer"));
});

test("an input and an output with the same name share a row under Node, and what is only one of them has a row of its own", async () => {
  const { page } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  await openPanelTab(page, "Node");
  await page.waitFor(`${part} .port`, "On");
  expect(await page.evaluate(`[...document.querySelectorAll("${part} [role=columnheader]")].map((heading) => heading.textContent)`)).toEqual(["Inputs", "Port", "Outputs"]);
  expect(await page.evaluate(`[...document.querySelectorAll("${part} .port")].map((row) => [row.querySelector(".in input") !== null, row.querySelector(".what").textContent.trim(), row.querySelector(".out input") !== null])`)).toEqual([[true, "On", true], [true, "Text", false], [true, "A", false], [true, "B", false], [false, "Error", true]]);
});

test("a block has its settings, and the same tab for what the node shows, which stays open", async () => {
  const { page } = flows;
  await page.click(`${node("Toggle")} .head`);
  await page.waitFor(".details h2", "Toggle");
  await page.waitFor(".details [aria-selected=true]", "Node");
  expect(await page.evaluate(`[...document.querySelectorAll(".details [role=tab]")].map((tab) => tab.textContent)`)).toEqual(["Settings", "Node"]);
});

test("a link leads to where it is drawn, in another flow, and the link is selected and in view with both of its nodes", async () => {
  const { page } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  await openPanelTab(page, "About");
  await page.click(`${part} section[aria-label="Links to it"] button`, "At night → Desk lamp");
  await page.waitUntil("the other flow", `location.hash.startsWith("#/flow/night:selected=l1")`);
  await page.waitFor(".details h2", "Link");
  await page.waitFor("[data-link=l1].selected");
  const isSeen = (title: string) => page.evaluate(`(() => { const box = document.querySelector(${JSON.stringify(node(title))}).getBoundingClientRect(); const around = document.querySelector("main .content").getBoundingClientRect(); return box.left >= around.left && box.right <= around.right && box.top >= around.top && box.bottom <= around.bottom; })()`);
  // The drawing moves there after the link has been selected.
  while (!((await isSeen("At night")) && (await isSeen("Desk lamp")))) await Bun.sleep(20);
  expect(await isSeen("Toggle")).toBe(false);
  // The same from inside that flow, after the user has looked at something else.
  await page.click(`${node("Desk lamp")} .head`);
  await page.click('[aria-label="Show all"]');
  await page.standStill();
  await openPanelTab(page, "About");
  await page.click(`${part} section[aria-label="Links to it"] button`, "At night → Desk lamp");
  await page.waitFor("[data-link=l1].selected");
  expect(await isSeen("Toggle")).toBe(false);
});

const address = () => flows.page.evaluate("decodeURIComponent(location.hash)");
const drawingPlace = () => flows.page.evaluate(`document.querySelector(".drawing").style.transform`);

test("the back button returns to the same node, tab and part of the drawing, first in that flow and then in the one before", async () => {
  const { page } = flows;
  // The second link was a step too, although it is in the same flow.
  await page.goBack();
  await page.waitFor(".details h2", "Desk lamp");
  await page.waitFor(".details [aria-selected=true]", "About");
  await page.waitFor(node("At night"));
  await page.goBack();
  await page.waitFor(node("Thermometer"));
  await page.waitFor(".details h2", "Desk lamp");
  await page.waitFor(".details [aria-selected=true]", "About");
  expect(await address()).toBe("#/flow/hall-light:selected=n1:tab=about");
});

test("the address has what is selected and seen, and shows the same when it is followed in a new page", async () => {
  const { page, home } = flows;
  const steps = await page.evaluate("history.length");
  await page.click(`${node("Thermometer")} .head`);
  await page.waitUntil("the node in the address", `location.hash.includes("selected=n2")`);
  await page.click('[aria-label="Back to 100 %"]');
  await page.click('[aria-label="Zoom out"]');
  await page.waitUntil("the part of the drawing in the address", `location.hash.includes("seen=")`);
  expect(await page.evaluate("history.length")).toBe(steps);
  const [copied, place] = [await address(), await drawingPlace()];
  await page.goTo("about:blank");
  await page.goTo(`${home.address}${copied}`);
  await page.waitFor(".details h2", "Thermometer");
  await page.waitFor(".details [aria-selected=true]", "About");
  const numbers = (text: string) => text.match(/-?[\d.]+/g)!.map(Number);
  const [before, after] = [numbers(place), numbers(await drawingPlace())];
  before.forEach((each, index) => expect(Math.abs(each - after[index]!)).toBeLessThan(2));
  expect(await address()).toBe(copied);
});

test("the address without a flow becomes that of the flow that was open last", async () => {
  const { page } = flows;
  await page.goTo("about:blank");
  await page.goTo(`${flows.home.address}#/flow`);
  await page.waitFor(node("Thermometer"));
  await page.waitUntil("the address of the flow", `location.hash === "#/flow/hall-light"`);
  await page.click(`${node("Desk lamp")} .head`);
  await page.waitFor(".details h2", "Desk lamp");
});

test("what leads to another object opens the Explorer there", async () => {
  const { page } = flows;
  await page.click(`${node("Thermometer")} .head`);
  await openPanelTab(page, "About");
  await page.click(`${part} .facts .link`, "Desk lamp");
  await page.waitUntil("the Explorer", `location.hash === "#/explorer/wall/lamp"`);
  await page.waitFor(".object h2", "Desk lamp");
  await page.goBack();
  await page.waitFor(".details h2", "Thermometer");
});

test("somebody who is not an administrator sees the object, changes nothing about it, and is not led to the Explorer", async () => {
  const { home } = flows;
  const administrator = await home.connectAdministrator();
  await administrator.patch("wall/lamp", { userTags: { zone: ["upstairs"] } });
  const visitor = await home.openPage();
  await visitor.waitFor("h1", "Waiting for approval");
  await administrator.call(`client/${await visitor.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`);
  await visitor.waitFor("nav a", "Flows");
  await visitor.goTo(`${home.address}/#/flow`);
  await visitor.click(".tree .name", "Hall light");
  await visitor.click(`${node("Desk lamp")} .head`);
  await openPanelTab(visitor, "About");
  await visitor.waitFor(`${part} section[aria-label="User tags"]`, "upstairs");
  expect(await visitor.evaluate(`document.querySelectorAll('${part} section[aria-label="User tags"] :is(input, select, button, form)').length`)).toBe(0);
  await visitor.waitUntilGone(".details button", "Show in the Explorer");
});

test("without the Explorer, the rest of the panel works as before", async () => {
  const { page, wall } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  await openPanelTab(page, "Control");
  await page.waitFor(`${part} .object`);
  await wall.call("plugin/explorer:calls.setDisabled", { value: true });
  await page.waitUntilGone(`${part} .object`);
  await page.waitFor(shownBox("On, input"));
  // The values are here now, since they are nowhere else.
  await page.waitFor(`${part} .port .value`, "true");
  expect(await flows.count(".details [role=tab]")).toBe(0);
  await page.waitFor(port("Desk lamp", "inputs.on"));
});

test("nothing went wrong on the page", () => {
  expect(flows.page.problems).toEqual([]);
});
