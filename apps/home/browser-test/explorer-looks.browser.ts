// @plugins explorer, history, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { defineType, type Client, type OwnedObject } from "@f1/sdk";
import { switchable } from "@home/sdk";
import { writePlugin } from "@f1/server/testing";
import type { Page } from "@f1/browser-test";
import { openTab, startTestHome, type TestHome } from "./home.ts";

// A plugin decides how the objects of its types look in the Explorer, as much or as little as it wants.

/** In this repo, so that the plugins can use the SDKs. Git ignores it. */
const folder = `${import.meta.dir}/../dist/looks-${crypto.randomUUID()}`;
let home: TestHome;
let page: Page;
let owner: Client;
let pump: OwnedObject;
let tank: OwnedObject;

/** Replaces one tab and removes another, and its styles are for everything on the page, as far as it knows. */
const partly = `<script setup lang="ts">
import { ref } from "vue";
import { ObjectTemplate, PortTable } from "@f1/explorer-sdk";
defineProps<{ id: string }>();
const count = ref(0);
const isTopShown = ref(true);
</script>
<template>
  <ObjectTemplate>
    <template #control="{ object }">
      <button v-if="isTopShown" class="top" @click="isTopShown = false">Hide me</button>
      <strong class="outdoor">Outdoor of {{ object.name }}: {{ object.outputs.outdoor.value }}</strong>
      <button class="counting" @click="count++">Counted {{ count }}</button>
      <PortTable :ports="['on', 'indoor']" />
      <p class="bottom">The end of {{ id }}</p>
    </template>
    <template #links />
  </ObjectTemplate>
</template>
<style>
* { letter-spacing: 3px; }
div, article, section, header, h2, h3, p, span, button { background: rgb(1, 2, 3); }
.port, .card, .table { display: none; }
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

/** Uses the building blocks, also those of another object. */
const built = `<script setup lang="ts">
import { ref } from "vue";
import { Card, HistoryGraph, ObjectTemplate, PortTable, Row } from "@f1/explorer-sdk";
defineProps<{ id: string }>();
const output = ref("level");
</script>
<template>
  <ObjectTemplate>
    <template #control="{ object }">
      <Card title="Summary" :count="2">
        <Row name="Filled" description="How full it is"><b class="filled">{{ object.outputs.level.value }} %</b><template #below><i class="more">More of it</i></template></Row>
      </Card>
      <div class="around"><PortTable :ports="['empty', 'nothing', 'level']" /></div>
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
  const tankType = defineType({ name: "test-administrator.tank@1", outputs: { level: { portType: "state", valueType: { type: "number@1", unit: "%" }, recording: true }, state: { portType: "state", valueType: "string@1", recording: true } }, calls: { empty: {} } });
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
const styleOf = (selector: string, property: string): Promise<string> => page.evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(selector)}))[${JSON.stringify(property)}]`);

const tabs = (): Promise<string[]> => page.evaluate(`[...document.querySelectorAll(".object [role=tab]")].map((tab) => tab.textContent)`);

test("a plugin replaces a tab and removes another, and the rest is generic", async () => {
  await page.waitFor(".outdoor", "Outdoor of Pump: 4");
  await page.waitFor(".bottom", "The end of test-administrator/pump");
  await page.waitFor(".object h2", "Pump");
  await page.waitFor(".object [role=switch]");
  // Only the ports that it has chosen, in its order.
  expect(await page.evaluate(`[...document.querySelectorAll(".object .port .name")].map((name) => name.textContent)`)).toEqual(["On", "Indoor"]);
  expect(await tabs()).toEqual(["Control", "About"]);
  await openTab(page, "About");
  await page.waitFor(".object code", "test-administrator/pump");
  expect(await isThere(".outdoor")).toBe(false);
  await openTab(page, "Control");
});

test("what a plugin shows goes on when the object and its own state change", async () => {
  await page.click(".counting");
  await page.waitFor(".counting", "Counted 1");
  pump.patch({ outputs: { outdoor: { value: 5 } } });
  await page.waitFor(".outdoor", "Outdoor of Pump: 5");
  await page.waitFor(".counting", "Counted 1");
  await page.click(".top");
  await page.waitUntilGone(".top");
});

test("the styles of the plugin and of the Explorer count only for what each of them shows", async () => {
  for (const mine of [".outdoor", ".counting", ".bottom"]) expect(await styleOf(mine, "letterSpacing")).toBe("3px");
  expect(await styleOf(".bottom", "backgroundColor")).toBe("rgb(1, 2, 3)");
  const reached = `[...document.querySelectorAll(".object h2, .object .port, .object .table, .object .head, .object [role=tab], .object [role=switch], .objects button")].filter((element) => { const { backgroundColor, letterSpacing, display } = getComputedStyle(element); return backgroundColor === "rgb(1, 2, 3)" || letterSpacing === "3px" || display === "none"; }).map(({ outerHTML }) => outerHTML.slice(0, 100))`;
  expect(await page.evaluate(reached)).toEqual([]);
});

test("the user can choose another look or the generic one, for all objects with the same types", async () => {
  await page.choose(".look select", "Mine");
  await page.waitFor(".mine", "All of it is mine: 5");
  expect(await isThere(".object .port")).toBe(false);
  await page.choose(".look select", "Default UI");
  await page.waitFor(".object .port", "Reset");
  await page.waitFor(".object .port", "Secret");
  expect(await tabs()).toContain("Links");
  expect(await isThere(".outdoor, .bottom, .mine")).toBe(false);
  await open("Boiler");
  await page.waitFor(".mine", "All of it is mine: 7");
  await open("Pump");
  await page.waitFor(".object .port", "Reset");
  await page.choose(".look select", "Pump");
  await page.waitFor(".outdoor");
});

test("with only one look, there is a button for the generic one", async () => {
  await open("Boiler");
  await page.waitFor(".mine");
  await page.click(".look button", "default UI");
  await page.waitFor(".object .port", "Outdoor");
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
  await page.waitFor(".object .port", "Outdoor");
  await page.evaluate(`document.title = "fine"`);
  await page.click(".look button", "Try again");
  await page.waitFor(".mine");
  expect(page.problems.splice(0).map((problem) => problem.includes("The click broke") || problem.includes("No look today"))).toEqual([true, true]);
});

test("a plugin builds with the table, the rows, the cards and the graphs of the Explorer", async () => {
  await open("Tank");
  await page.waitFor(".around .port", "Level");
  // In its order, and without the one that the object does not have.
  expect(await page.evaluate(`[...document.querySelectorAll(".around .port .name")].map((name) => name.textContent)`)).toEqual(["Empty", "Level"]);
  await page.waitFor("[aria-label=Summary] h3", "Summary2");
  await page.waitFor("[aria-label=Summary]", "How full it is");
  await page.waitFor(".filled", "60 %");
  await page.waitFor(".more", "More of it");
  await page.waitFor("[aria-label=Today] svg");
  await page.waitFor("[aria-label=Elsewhere] .history[aria-busy=false]");
  expect(await styleOf(".filled", "color")).toBe("rgb(1, 2, 3)");
  for (const theirs of ["[aria-label=Summary]", "[aria-label=Summary] h3", "[aria-label=Today] svg", ".around .name"]) expect(await styleOf(theirs, "color")).not.toBe("rgb(1, 2, 3)");
  await page.click(".around button", "Run Empty");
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
  await page.waitFor(".object .port", "Outdoor");
  await page.evaluate(`document.title = "fine"`);
  expect(page.problems.splice(0).map((problem) => problem.includes("Nothing came"))).toEqual([true]);
});

test("an object without a look of its own has no choice", async () => {
  await open("Reading lamp");
  await page.waitFor(".object h2", "Reading lamp");
  await page.waitFor(".object .port");
  expect(await isThere(".look")).toBe(false);
});
