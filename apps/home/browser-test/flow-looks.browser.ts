// @plugins flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { writePlugin } from "@f1/server/testing";
import { node, openPanelTab, port, startFlowHome, type FlowHome } from "./flow-home.ts";

// A plugin that knows only the flow SDK decides what the nodes of its types look like, as much or as little as it wants.

/** In this repo, so that the plugins can use the SDKs. Git ignores it. */
const folder = `${import.meta.dir}/../dist/node-looks-${crypto.randomUUID()}`;
let flows: FlowHome;

/** Removes the heading and some ports, replaces others, and has a body. It fails for a node with a certain name. */
const look = `<script setup lang="ts">
import { NodeTemplate, type NodeInfo } from "@f1/flow-sdk";
const { node } = defineProps<{ node: NodeInfo }>();
if (node.name.includes("fail")) throw new Error("No look today");
const firstObject = node.objectId;
</script>
<template>
  <NodeTemplate :min-width="300" :min-height="90">
    <template #heading />
    <template #input:text />
    <template #input:on="{ port }"><b class="own-row">{{ port.role }} {{ port.label }}</b></template>
    <template #outputs><i class="all-outputs">All outputs</i></template>
    <template #body="{ width, height }"><p class="own-body" :title="firstObject">{{ width }} × {{ height }}</p><input class="own-field" aria-label="Own field" /></template>
  </NodeTemplate>
</template>
<style>
* { letter-spacing: 3px; }
.head, .port, .row { display: none !important; }
</style>
`;

beforeAll(async () => {
  const entry = `import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { NodeTemplate } from "@f1/flow-sdk";
import View from "./View.vue";
export default definePluginUi({ fills: [fillTemplate(NodeTemplate, { type: "lamp@1", title: "Own lamp", component: View })] });
`;
  flows = await startFlowHome({ plugins: [await writePlugin(folder, "looks", { "View.vue": look, "index.ts": entry })] });
  await flows.create("Hall light");
  await flows.add("Objects", "Desk lamp");
  await flows.page.waitFor(`${node("Desk lamp")} .own-body`);
});

afterAll(async () => {
  try {
    await flows?.home.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

test("a look removes, replaces and adds parts, and its styles count only in those", async () => {
  const { page, count } = flows;
  await page.waitFor(".own-row", "input On");
  await page.waitFor(".all-outputs", "All outputs");
  // 8 above the ports, two rows of them, 90 for the body and 22 for the button with "1 more" are 172, and the next line of the grid is at 180.
  await page.waitFor(".own-body", "300 × 98");
  expect(await count(`${node("Desk lamp")} .head`)).toBe(0);
  expect(await count(port("Desk lamp", "inputs.text"))).toBe(0);
  // Its styles say that no port is shown, but the ports are not in its slots.
  await page.waitFor(`${port("Desk lamp", "inputs.on")}`);
  expect(await page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(port("Desk lamp", "inputs.on"))})).letterSpacing`)).toBe("normal");
  expect(await page.evaluate(`getComputedStyle(document.querySelector(".own-body")).letterSpacing`)).toBe("3px");
});

test("a port that the look has removed is there while it has a link", async () => {
  const { page, add, link, untilLinks } = flows;
  await page.click(`${node("Desk lamp")} .own-body`);
  await openPanelTab(page, "Node");
  await page.choose("#node-look", "Default UI");
  await page.waitFor(port("Desk lamp", "inputs.text"));
  await add("Blocks", "Script");
  await page.click("button", "Show all");
  await page.standStill();
  await link(port("Script", "outputs.log"), port("Desk lamp", "inputs.text"));
  await untilLinks(1);
  await page.click(`${node("Desk lamp")} .head`);
  await page.choose("#node-look", "Own lamp");
  await page.waitFor(`${node("Desk lamp")} .own-body`);
  await page.waitFor(port("Desk lamp", "inputs.text"));
});

test("a field in a node can be written in, and dragging in it does not move the node", async () => {
  const { page, placeOf } = flows;
  const before = await placeOf(node("Desk lamp"));
  await page.type(".own-field", "Hello");
  await page.drag(".own-field", 80);
  expect(await placeOf(node("Desk lamp"))).toEqual(before);
  expect(await page.evaluate(`document.querySelector(".own-field").value`)).toBe("Hello");
});

test("a node that is given another object begins its look again", async () => {
  const { page, wall, create } = flows;
  wall.announce("spare", { type: ["lamp@1"], name: "Spare lamp", definition: { inputs: { on: { portType: "state", valueType: "boolean@1" } } } } as never);
  await page.click("[role=tab]", "Flows");
  await create("Moved");
  const save = (object: string) => wall.call("flow/moved:calls.saveDraft", { flowGraph: { nodes: [{ id: "n1", x: 0, y: 0, object, name: "The lamp" }, { id: "n2", x: 0, y: 300, object: "wall/spare", name: "The spare" }], links: [] } });
  await save("wall/lamp");
  await page.waitFor(`${node("The lamp")} .own-body[title="wall/lamp"]`);
  // The page knows the other lamp already, so there is no moment without a look.
  await page.waitFor(`${node("The spare")} .own-body`);
  await save("wall/spare");
  await page.waitFor(`${node("The lamp")} .own-body[title="wall/spare"]`);
});

test("a look that fails is replaced by the generic one, and the node and the panel say why", async () => {
  const { page, count, wall, create } = flows;
  await page.click("[role=tab]", "Flows");
  await create("Broken");
  await wall.call("flow/broken:calls.saveDraft", { flowGraph: { nodes: [{ id: "n1", x: 0, y: 0, object: "wall/lamp", name: "Desk lamp" }, { id: "n2", x: 0, y: 300, object: "wall/lamp", name: "It must fail" }], links: [] } });
  await page.waitFor(`${node("It must fail")} .head`);
  await page.waitFor(`${node("It must fail")} .mistake`);
  await page.waitFor(`${node("Desk lamp")} .own-body`);
  expect(await count(`${node("Desk lamp")} .mistake`)).toBe(0);
  await page.click(`${node("It must fail")} .head`);
  await page.waitFor(".details [role=alert]", "No look today");
  // The page also writes it in its console, for whoever makes the plugin.
  expect(page.problems.splice(0).map((problem) => problem.includes("No look today"))).toEqual([true]);
});
