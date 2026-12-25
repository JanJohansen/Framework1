import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { writePlugin } from "../test/made-up-plugin.ts";
import { node, port, startFlowHome, type FlowHome } from "./flow-home.ts";

// The object behind a node, as the Explorer shows it, in the panel of the flow editor. The tests build on each other, as a user does.

/** In this repo, so that the plugin can use the SDKs. Git ignores it. */
const folder = `${import.meta.dir}/../dist/object-in-flow-${crypto.randomUUID()}`;
let flows: FlowHome;
const part = '.details [aria-label="The object itself"]';

/** A look for the thermometer in the Explorer, whose styles would ruin both the flow editor and the Explorer. */
const look = `<script setup lang="ts">
import { ObjectTemplate } from "@f1/explorer-sdk";
defineProps<{ id: string }>();
</script>
<template><ObjectTemplate><template #top="{ object }"><b class="own-top">Look of {{ object.name }}</b></template></ObjectTemplate></template>
<style>* { letter-spacing: 3px; }</style>
`;

beforeAll(async () => {
  const entry = `import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { ObjectTemplate } from "@f1/explorer-sdk";
import View from "./View.vue";
export default definePluginUi({ fills: [fillTemplate(ObjectTemplate, { type: "thermometer@1", title: "Warm", component: View })] });
`;
  flows = await startFlowHome({ plugins: [await writePlugin(folder, "warm", { "View.vue": look, "index.ts": entry })] });
  const warmth = { portType: "state", name: "Warmth", valueType: { type: "number@1", unit: "°C" }, recording: "measurement" };
  flows.wall.announce("thermometer", { type: ["thermometer@1"], name: "Thermometer", tags: { near: ["wall/lamp"] }, definition: { outputs: { warmth } }, outputs: { warmth: { value: 21 } } } as never);
  const nodes = [
    { id: "n1", x: 0, y: 0, object: "wall/lamp", name: "Desk lamp" },
    { id: "n2", x: 330, y: 0, object: "wall/thermometer", name: "Thermometer" },
    { id: "n3", x: 0, y: 330, type: "flow.toggle@1", settings: {} },
  ];
  const flow = await flows.wall.call("flow/engine:calls.create", { name: "Hall light" });
  await flows.wall.call(`${flow}:calls.saveDraft`, { drawing: { nodes, links: [] } });
  await flows.wall.call(`${flow}:calls.deploy`);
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

test("the object is folded together until it is opened, and is then as in the Explorer", async () => {
  const { page, count } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  await page.waitFor(`${part} summary`, "The object itself");
  expect(await count(`${part} .object`)).toBe(0);
  await page.click(`${part} summary`);
  await page.waitFor(`${part} .hint`, "at once");
  await page.waitFor(`${part} .object h2`, "Desk lamp");
  await page.waitFor(`${part} [aria-label="Inputs"] [role=switch]`);
  await page.waitFor(`${part} .object summary`, "User tags");
  expect(await count(`${part} .back`)).toBe(0);
  // It is no wider than the panel.
  expect(await page.evaluate(`(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)(document.querySelector(".details").parentElement)`)).toBe(0);
});

test("a lamp is turned on from there at once, without changing the drawing", async () => {
  const { page, asked } = flows;
  await page.click(`${part} [aria-label="Inputs"] [role=switch]`);
  await page.waitFor(`${node("Desk lamp")} .output .value`, "true");
  expect(asked).toEqual([true]);
  await page.waitFor(".toolbar .status", "Deployed");
});

test("the keys of the drawing do nothing while something in the object has the focus", async () => {
  const { page, count } = flows;
  await page.click(`${part} .object .choice button`, "Outputs");
  for (const key of ["Delete", "ArrowRight"] as const) await page.press(key);
  await page.waitFor(".toolbar .status", "Deployed");
  expect(await count("[data-node]")).toBe(3);
});

test("it stays open for the next object, with the look that a plugin has made, and the styles of all three stay apart", async () => {
  const { page } = flows;
  await page.click(`${node("Thermometer")} .head`);
  await page.waitFor(`${part} .own-top`, "Look of Thermometer");
  const spacing = (selector: string) => page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)})).letterSpacing`);
  expect(await spacing(`${part} .own-top`)).toBe("3px");
  for (const selector of [`${part} .object h2`, `${part} .hint`, `${node("Thermometer")} .head`]) expect(await spacing(selector)).not.toBe("3px");
  await page.click(`${part} .look button`, "generic");
  await page.waitUntilGone(`${part} .own-top`);
});

test("the history opens over the flow, and closing it leaves the flow as it was", async () => {
  const { page } = flows;
  const address = await page.evaluate("location.hash");
  await page.click(`${part} [aria-label="Outputs"] [aria-label^="History"]`);
  await page.waitFor("dialog[open] h2", "Warmth");
  await page.click("dialog[open] .ranges button", "Week");
  await page.waitFor("dialog[open] .ranges [aria-pressed=true]", "Week");
  expect(await page.evaluate("location.hash")).toBe(address);
  await page.click("dialog[open] .close");
  await page.waitUntilGone("dialog[open]");
  await page.waitFor(node("Thermometer"));
});

test("the ports can be folded together, and the browser remembers what is open", async () => {
  const { page, count } = flows;
  await page.click('.details [aria-label="Shown ports"] summary');
  await page.waitUntilGone('.details [aria-label="Shown ports"] label');
  await page.reload();
  await page.click(`${node("Desk lamp")} .head`);
  await page.waitFor(`${part} .object h2`, "Desk lamp");
  expect(await count('.details [aria-label="Shown ports"] label')).toBe(0);
  await page.click('.details [aria-label="Shown ports"] summary');
  await page.waitFor('.details [aria-label="Shown ports"] label', "On");
});

test("a block has only its settings", async () => {
  const { page, count } = flows;
  await page.click(`${node("Toggle")} .head`);
  await page.waitFor(".details .type", "Toggle");
  expect(await count(part)).toBe(0);
});

test("what leads to another object opens the Explorer there", async () => {
  const { page } = flows;
  await page.click(`${node("Thermometer")} .head`);
  await page.click(`${part} .facts .link`, "Desk lamp");
  await page.waitUntil("the Explorer", `location.hash === "#/explorer/wall/lamp"`);
  await page.waitFor(".object h2", "Desk lamp");
  await page.goBack();
  await page.waitFor(node("Desk lamp"));
});

test("without the Explorer, the rest of the panel works as before", async () => {
  const { page, wall } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  await page.waitFor(`${part} .object h2`);
  await wall.call("plugin/explorer:calls.setDisabled", { value: true });
  await page.waitUntilGone(part);
  await page.waitFor('.details [aria-label="Shown ports"] label', "On");
  await page.waitFor(port("Desk lamp", "inputs.on"));
});

test("nothing went wrong on the page", () => {
  expect(flows.page.problems).toEqual([]);
});
