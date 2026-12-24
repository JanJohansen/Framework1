import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { defineType, switchable, type Client, type OwnedObject } from "@f1/sdk";
import { writePlugin } from "../test/made-up-plugin.ts";
import type { Page } from "./browser.ts";
import { startTestHome, type TestHome } from "./home.ts";

// A plugin decides how the objects of its types look in the Explorer, as much or as little as it wants.

/** In this repo, so that the plugins can use the SDKs. Git ignores it. */
const folder = `${import.meta.dir}/../dist/looks-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;
let owner: Client;
let pump: OwnedObject;
let tank: OwnedObject;

/** Changes a part of everything there is, and its styles are for everything on the page, as far as it knows. */
const partly = `<script setup lang="ts">
import { ref } from "vue";
import { ObjectTemplate } from "@f1/explorer-sdk";
defineProps<{ id: string }>();
const count = ref(0);
const isTopShown = ref(true);
</script>
<template>
  <ObjectTemplate>
    <template #output:outdoor="{ object, port }"><strong class="outdoor">{{ port.label }} of {{ object.name }}: {{ object.outputs[port.name].value }}</strong></template>
    <template #output:secret />
    <template #calls />
    <template #top><button v-if="isTopShown" class="top" @click="isTopShown = false">Hide me</button></template>
    <template #besidePort="{ port }"><i v-if="port.name === 'indoor'" class="beside-it">{{ port.type }}</i></template>
    <template #belowPort="{ port }"><button v-if="port.name === 'indoor'" class="below-it" @click="count++">Counted {{ count }}</button></template>
    <template #belowOutputs><p class="below-card">Below the outputs</p></template>
    <template #userTags />
    <template #bottom><p class="bottom">The end of {{ id }}</p></template>
  </ObjectTemplate>
</template>
<style>
* { letter-spacing: 3px; }
div, article, section, header, h2, h3, p, span, button { background: rgb(1, 2, 3); }
.port, .card { display: none; }
</style>
`;

/** Does not use the template at all, and can be made to fail in different ways. */
const own = `<script setup lang="ts">
import { computed } from "vue";
import { useF1 } from "@f1/sdk/vue";
const { id } = defineProps<{ id: string }>();
const f1 = useF1();
const live = f1.subscribe(id);
if (document.title.includes("fail")) throw new Error("No look today");
const text = computed(() => "All of it is mine: " + live.data?.outputs.outdoor.value);
function fail() { throw new Error("The click broke"); }
</script>
<template><h2 class="mine">{{ text }}</h2><button class="fail" @click="fail">Fail</button></template>
`;

/** Has to wait for something before it can be drawn, which can fail. */
const waiting = `<script setup lang="ts">
import { useF1 } from "@f1/sdk/vue";
const { id } = defineProps<{ id: string }>();
const { name } = await useF1().get(id) as { name: string };
if (document.title.includes("fail")) throw new Error("Nothing came");
</script>
<template><p class="waited">Waited for {{ name }}</p></template>
`;

/** Uses the building blocks: around the generic row of the same port, and in cards of its own. */
const built = `<script setup lang="ts">
import { ref } from "vue";
import { Card, HistoryGraph, ObjectPort, ObjectTemplate, Row } from "@f1/explorer-sdk";
defineProps<{ id: string }>();
const output = ref("level");
</script>
<template>
  <ObjectTemplate>
    <template #output:level="{ port }"><div class="around"><ObjectPort type="output" :name="port.name" /></div></template>
    <template #belowPort="{ port }"><i class="under">Under {{ port.label }}</i></template>
    <template #top="{ object }">
      <Card title="Summary" :count="2">
        <Row name="Filled" description="How full it is"><b class="filled">{{ object.outputs.level.value }} %</b><template #below><i class="more">More of it</i></template></Row>
        <ObjectPort type="call" name="empty" />
        <ObjectPort type="output" name="nothing" />
      </Card>
      <Card title="Today" spaced><HistoryGraph :output="output" /><button class="other" @click="output = 'state'">Other</button></Card>
      <Card title="Elsewhere" spaced><HistoryGraph output="outdoor" object="test-administrator/boiler" range="hour" /></Card>
    </template>
  </ObjectTemplate>
</template>
<style>
.filled, .more { color: rgb(1, 2, 3); }
.name, .card, h3, svg { color: rgb(1, 2, 3); }
</style>
`;

const entry = (fills: string, imports: string) => `import { fillTemplate, definePluginUi } from "@f1/sdk/vue";
import { ObjectTemplate } from "@f1/explorer-sdk";
${imports}
export default definePluginUi({ fills: [${fills}] });
`;

beforeAll(async () => {
  const plugins = [
    await writePlugin(folder, "partly", { "View.vue": partly, "index.ts": entry('fillTemplate(ObjectTemplate, { type: "test-administrator.pump@1", title: "Pump", component: View })', 'import View from "./View.vue";') }),
    await writePlugin(folder, "own", {
      "View.vue": own,
      "index.ts": entry('fillTemplate(ObjectTemplate, { type: "test-administrator.boiler@1", title: "Boiler", component: View }), fillTemplate(ObjectTemplate, { type: "test-administrator.pump@1", title: "Mine", component: View })', 'import View from "./View.vue";'),
    }),
    await writePlugin(folder, "waiting", { "View.vue": waiting, "index.ts": entry('fillTemplate(ObjectTemplate, { type: "test-administrator.kettle@1", title: "Kettle", component: View })', 'import View from "./View.vue";') }),
    await writePlugin(folder, "built", { "View.vue": built, "index.ts": entry('fillTemplate(ObjectTemplate, { type: "test-administrator.tank@1", title: "Tank", component: View })', 'import View from "./View.vue";') }),
  ];
  home = await startTestHome({ plugins });
  owner = await home.connectAdministrator();
  const number = { portType: "state", valueType: "number@1" } as const;
  const pumpType = defineType({ name: "test-administrator.pump@1", outputs: { outdoor: { ...number, name: "Outdoor" }, indoor: number, secret: number }, calls: { reset: {} } });
  const boilerType = defineType({ name: "test-administrator.boiler@1", outputs: { outdoor: number } });
  pump = owner.announce("pump", {
    name: "Pump",
    type: [pumpType, switchable],
    outputs: { outdoor: { value: 4 }, indoor: { value: 21 }, secret: { value: 42 }, on: { value: true } },
    onInput: { on: () => {} },
    onCall: { reset: () => {} },
  });
  owner.announce("boiler", { name: "Boiler", type: [boilerType], outputs: { outdoor: { value: 7 } } });
  const tankType = defineType({ name: "test-administrator.tank@1", outputs: { level: { portType: "state", valueType: { type: "number@1", unit: "%" }, recording: "measurement" }, state: { portType: "state", valueType: "string@1", recording: "log" } }, calls: { empty: {} } });
  owner.announce("kettle", { name: "Kettle", type: [defineType({ name: "test-administrator.kettle@1", outputs: { outdoor: number } })], outputs: { outdoor: { value: 7 } } });
  tank = owner.announce("tank", { name: "Tank", type: [tankType], outputs: { level: { value: 60 }, state: { value: "Half full" } }, onCall: { empty: () => void tank.patch({ outputs: { level: { value: 0 } } }) } });
  page = await home.openAsAdministrator();
  await page.click("nav a", "Explorer");
  await open("Pump");
});

afterAll(async () => {
  try {
    await home?.stop();
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});

async function open(name: string) {
  await page.waitFor(".objects button", name);
  await page.click(".objects button", name);
}
const isThere = (selector: string): Promise<boolean> => page.evaluate(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const titles = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll(".object .choice button")].map((button) => button.textContent.trim())`);
const styleOf = (selector: string, property: string): Promise<string> => page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(property)}]`);

test("a plugin replaces, removes and adds parts, and the rest is generic", async () => {
  await page.waitFor(".outdoor", "Outdoor of Pump: 4");
  // The generic parts are still there.
  await page.waitFor(".object h2", "Pump");
  await page.waitFor(".object [aria-label=Outputs]", "Indoor");
  await page.waitFor(".object [role=switch]");
  // The secret output is removed and not counted, and there are no calls.
  expect(await titles()).toEqual(["All", "Inputs1", "Outputs3"]);
  expect(await page.text()).not.toContain("Secret");
  expect(await isThere(".object [aria-label=Calls]")).toBe(false);
  expect(await isThere('.object [aria-label="User tags"]')).toBe(false);
  expect(await page.evaluate(`document.querySelector(".beside-it").closest(".port").textContent`)).toContain("Indoor");
  expect(await page.evaluate(`document.querySelectorAll(".beside-it, .below-it").length`)).toBe(2);
  await page.waitFor(".below-card");
  await page.waitFor(".bottom", "The end of test-administrator/pump");
});

test("what a plugin has added goes on when the object and its own state change", async () => {
  await page.click(".below-it");
  await page.waitFor(".below-it", "Counted 1");
  pump.patch({ outputs: { outdoor: { value: 5 } } });
  await page.waitFor(".outdoor", "Outdoor of Pump: 5");
  await page.waitFor(".below-it", "Counted 1");
  await page.click(".top");
  await page.waitUntilGone(".top");
});

test("the styles of the plugin and of the Explorer count only for what each of them shows", async () => {
  for (const mine of [".outdoor", ".beside-it", ".below-card", ".bottom"]) expect(await styleOf(mine, "letterSpacing")).toBe("3px");
  expect(await styleOf(".below-card", "backgroundColor")).toBe("rgb(1, 2, 3)");
  const reached = `[...document.querySelectorAll(".object h2, .object .port, .object .card, .object h3, .object .choice button, .object [role=switch], .objects button")].filter((element) => { const { backgroundColor, letterSpacing, display } = getComputedStyle(element); return backgroundColor === "rgb(1, 2, 3)" || letterSpacing === "3px" || display === "none"; }).map(({ outerHTML }) => outerHTML.slice(0, 100))`;
  expect(await page.evaluate(reached)).toEqual([]);
});

test("the user can choose another look or the generic one, for all objects with the same types", async () => {
  await page.choose(".look select", "Mine");
  await page.waitFor(".mine", "All of it is mine: 5");
  expect(await isThere(".object .port")).toBe(false);
  await page.choose(".look select", "Generic");
  await page.waitFor(".object [aria-label=Calls]");
  await page.waitFor(".object [aria-label=Outputs]", "Secret");
  expect(await isThere(".outdoor, .below-card, .mine")).toBe(false);
  await open("Boiler");
  await page.waitFor(".mine", "All of it is mine: 7");
  await open("Pump");
  await page.waitFor(".object [aria-label=Calls]");
  await page.choose(".look select", "Pump");
  await page.waitFor(".outdoor");
});

test("with only one look, there is a button for the generic one", async () => {
  await open("Boiler");
  await page.waitFor(".mine");
  await page.click(".look button", "generic");
  await page.waitFor(".object [aria-label=Outputs]", "Outdoor");
  await page.click(".look button", "Boiler");
  await page.waitFor(".mine");
});

test("a look that fails later says so and stays, and one that cannot be shown is replaced by the generic one", async () => {
  await page.click(".fail");
  await page.waitFor(".object [role=alert]", "The click broke");
  await page.waitFor(".mine");
  await open("Pump");
  await page.waitFor(".outdoor");
  await page.evaluate(`document.title = "fail"`);
  await open("Boiler");
  await page.waitFor(".look", "“Boiler” cannot be shown. No look today");
  await page.waitFor(".object [aria-label=Outputs]", "Outdoor");
  await page.evaluate(`document.title = "fine"`);
  await page.click(".look button", "Try again");
  await page.waitFor(".mine");
  expect(page.problems.splice(0).map((problem) => problem.includes("The click broke") || problem.includes("No look today"))).toEqual([true, true]);
});

test("a plugin builds with the rows, the cards and the graphs of the Explorer", async () => {
  await open("Tank");
  await page.waitFor(".around .port", "Level");
  // What is added below each port is not added to a row that the plugin places itself, so only the rows in the usual cards have it.
  expect(await page.evaluate(`[...document.querySelectorAll(".under")].map((element) => element.textContent).sort()`)).toEqual(["Under Empty", "Under State"]);
  await page.waitFor("[aria-label=Summary] h3", "Summary2");
  await page.waitFor("[aria-label=Summary]", "How full it is");
  await page.waitFor(".filled", "60 %");
  await page.waitFor(".more", "More of it");
  await page.waitFor("[aria-label=Summary]", "The object has no output called “nothing”.");
  await page.waitFor("[aria-label=Today] svg");
  await page.waitFor("[aria-label=Elsewhere] .history[aria-busy=false]");
  expect(await styleOf(".filled", "color")).toBe("rgb(1, 2, 3)");
  for (const theirs of ["[aria-label=Summary]", "[aria-label=Summary] h3", "[aria-label=Today] svg", ".around .name"]) expect(await styleOf(theirs, "color")).not.toBe("rgb(1, 2, 3)");
  await page.click("[aria-label=Summary] button", "Empty");
  await page.waitFor(".filled", "0 %");
  // Another output gets its own history.
  await page.click(".other");
  await page.waitFor("[aria-label=Today] table", "Half full");
  expect(await isThere("[aria-label=Today] svg")).toBe(false);
});

test("a look can wait for something before it is drawn, and is replaced by the generic one if that fails", async () => {
  await open("Kettle");
  await page.waitFor(".waited", "Waited for Kettle");
  await open("Tank");
  await page.evaluate(`document.title = "fail"`);
  await open("Kettle");
  await page.waitFor(".look", "“Kettle” cannot be shown. Nothing came");
  await page.waitFor(".object [aria-label=Outputs]", "Outdoor");
  await page.evaluate(`document.title = "fine"`);
  expect(page.problems.splice(0).map((problem) => problem.includes("Nothing came"))).toEqual([true]);
});

test("an object without a look of its own has no choice", async () => {
  await open("Reading lamp");
  await page.waitFor(".object h2", "Reading lamp");
  await page.waitFor(".object .port");
  expect(await isThere(".look")).toBe(false);
});
