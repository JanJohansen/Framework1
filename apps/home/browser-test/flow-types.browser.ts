import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, port, startFlowHome, waitForCode, writeCode, type FlowHome } from "./flow-home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// A script is made a type in one flow, used in another, changed in one place, and given to the nodes that the user chooses. The flows are there already.
let flows: FlowHome;
const part = 'section[aria-label="Script type"]';
const dialog = "dialog[open]";
const code = (factor: number) => `function setup() {\n  calls.press.onCall(() => { outputs.total.value = inputs.step.value * ${factor}; });\n}`;

/** What the server has of a node, in what runs or in the draft. */
async function nodeOf(flow: string, id: string, which: "draft" | "deployed" = "deployed") {
  const { outputs } = (await flows.wall.get(`flow/${flow}`))!;
  return (outputs[which]?.value as { nodes: { id: string; type?: string; settings?: object; values?: object }[] } | undefined)?.nodes.find((each) => each.id === id);
}
async function open(flow: string, title: string) {
  await flows.page.click("[role=tab]", "Flows");
  await flows.page.click(".tree .name", flow);
  await flows.page.waitFor("header", flow);
  await flows.page.click(`${node(title)} .head`);
}

beforeAll(async () => {
  flows = await startFlowHome();
  const { wall, page } = flows;
  const settings = { inputs: [{ name: "step", valueType: "number@1" }], outputs: [{ name: "total", valueType: "number@1" }], calls: [{ name: "press", valueType: "none" }], code: code(1) };
  const nodes = [
    { id: "n1", x: 0, y: 0, object: "wall/button", name: "Wall button" },
    { id: "n2", x: 330, y: 0, type: "flow.script@1", name: "Counter", settings, values: { step: 5 } },
  ];
  const links = [{ id: "l1", from: { node: "n1", port: "outputs.pressed" }, to: { node: "n2", port: "calls.press" } }];
  for (const name of ["Hall light", "Kitchen"]) {
    const flow = await wall.call("flow/engine:calls.create", { name });
    await wall.call(`${flow}:calls.saveDraft`, { drawing: name === "Kitchen" ? { nodes: nodes.slice(0, 1), links: [] } : { nodes, links } });
    await wall.call(`${flow}:calls.deploy`);
  }
  await page.waitFor(".tree .name", "Kitchen");
  await open("Hall light", "Counter");
});

afterAll(async () => {
  await flows.home.stop();
});

test("a script is made a type, keeps its link and its value, and is listed with the blocks", async () => {
  const { page, count, untilSaved, untilDeployed } = flows;
  await page.click(`${part} button`, "Make it a type");
  await page.waitFor(`${part} form input`);
  await page.type(`${part} form input[type=text]`, "Step counter");
  await page.click(`${part} form button`, "Make the type");
  await page.waitFor(`${part} .name`, "Step counter");
  await page.waitFor(`${node("Counter")} .head`, "Step counter, version 1");
  expect(await count("[data-link]")).toBe(1);
  await untilSaved();
  expect(await nodeOf("hall-light", "n2", "draft")).toMatchObject({ type: "flow.script.step-counter@1", settings: {}, values: { step: 5 } });
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.click("[role=tab]", "Blocks");
  await page.waitFor(".left-panel .entry", "Step counter");
  await waitForCode(page, code(1));
});

test("the type is put in another flow, where a node begins with its values", async () => {
  const { page, wall, button, add } = flows;
  await open("Kitchen", "Wall button");
  await add("Blocks", "Step counter");
  await page.waitFor(`${node("Step counter")} .input .value`, "= 5");
  await page.click("button", "Show all");
  await page.standStill();
  await flows.link(port("Wall button", "outputs.pressed"), port("Step counter", "calls.press"));
  await flows.untilLinks(1);
  await page.click(".toolbar button", "Deploy");
  await flows.untilDeployed();
  button.emit("pressed");
  await page.waitFor(`${node("Step counter")} .output .value`, "5");
  expect(((await wall.get("flow/kitchen/n2:outputs.total")) as { value: unknown }).value).toBe(5);
});

test("a change is only in that node until the type is updated, and can be discarded", async () => {
  const { page, count } = flows;
  await page.click(`${node("Step counter")} .head`);
  await writeCode(page, code(3));
  await page.waitFor(part, "Changed here");
  await page.waitFor(`${node("Step counter")} .head`, "changed");
  await page.click(`${part} button`, "Discard changes");
  await page.waitUntilGone(part, "Changed here");
  await waitForCode(page, code(1));
  expect(await count(`${part} button.primary`)).toBe(0);
  await writeCode(page, code(2));
  await page.waitFor(part, "Changed here");
  expect(await nodeOf("hall-light", "n2")).toMatchObject({ type: "flow.script.step-counter@1", settings: {} });
});

test("an updated type says which nodes have the earlier version, and those that are chosen get it", async () => {
  const { page, count } = flows;
  await page.click(`${part} button`, "Update type");
  await page.waitFor(`${dialog} li`, "Counter");
  await page.waitFor(`${dialog} li .flow`, "Hall light");
  // The node that the version was made from is there too, since it has not been deployed.
  await page.waitFor(`${dialog} li`, "Runs version 1, and the draft has 2");
  expect(await count(`${dialog} li input:checked`)).toBe(2);
  expect(await findUnreadable(page)).toEqual([]);
  await page.click(`${dialog} button`, "Give 2 nodes version 2");
  await page.waitUntil("no node to be behind", `!document.querySelector(${JSON.stringify(`${dialog} li input`)})`);
  expect(await nodeOf("hall-light", "n2")).toMatchObject({ type: "flow.script.step-counter@2", values: { step: 5 } });
  expect(await nodeOf("hall-light", "n2", "draft")).toBeUndefined();
  expect(await count(".notice")).toBe(0);
});

test("a type can be renamed, and is not removed while a flow has it", async () => {
  const { page, count } = flows;
  expect(await count(`${dialog} footer button:disabled`)).toBe(1);
  await page.type(`${dialog} .fields input`, "Pulse counter");
  await page.press("Enter");
  await page.waitFor(`${dialog} h2`, "Pulse counter");
  await page.click(`${dialog} .close`);
  await page.waitUntilGone("dialog");
  await page.waitFor(`${part} .name`, "Pulse counter");
  await page.click("[role=tab]", "Blocks");
  await page.click('[aria-label="About the type Pulse counter"]');
  await page.waitFor(`${dialog} h2`, "Pulse counter");
  // Delete belongs to the window, and not to the drawing behind it.
  await page.press("Delete");
  await page.click(`${dialog} .close`);
  // A node without a name of its own is called what its type is called.
  expect(await count(node("Pulse counter"))).toBe(1);
});

test("when the type has got a newer version meanwhile, the user chooses what to do", async () => {
  const { page, wall, untilSaved } = flows;
  await page.click(`${node("Pulse counter")} .head`);
  await writeCode(page, code(4));
  await page.waitFor(part, "Changed here");
  await untilSaved();
  const { outputs } = (await wall.get("flow/script-types/step-counter"))!;
  const latest = (outputs.versions!.value as object[]).at(-1)!;
  const content = Object.fromEntries(Object.entries(latest).filter(([name]) => name !== "number" && name !== "madeAt"));
  await wall.call("flow/script-types/step-counter:calls.addVersion", { version: { ...content, code: code(9) }, basedOn: 2 });
  await page.click(`${part} button`, "Update type");
  await page.waitFor(`${part} .asking`, "There is a version 3");
  await page.click(`${part} .asking button`, "Make version 4 from this node");
  await page.waitFor(`${node("Pulse counter")} .head`, "Version 4");
  await page.waitFor(`${dialog} li input:checked`);
  await page.click(`${dialog} .close`);
  await page.waitUntilGone("dialog");
});

test("another version can be chosen, and the script can leave the type", async () => {
  const { page, untilSaved } = flows;
  await page.choose(`${part} select`, "2");
  await page.waitFor(part, "There is a newer version, 4");
  await waitForCode(page, code(2));
  await page.click(`${part} button`, "Make it a script of its own");
  await page.waitFor(`${part} button`, "Make it a type");
  await untilSaved();
  expect(await nodeOf("kitchen", "n2", "draft")).toMatchObject({ type: "flow.script@1", settings: { code: code(2) }, values: { step: 5 } });
  await page.click(".toolbar button[aria-label^=Undo], .toolbar button[title^=Undo]");
  await page.waitFor(`${node("Pulse counter")} .head`, "Version 2");
});

test("a node whose version is gone says so, and another can be chosen", async () => {
  const { page, wall, untilDeployed } = flows;
  await page.choose(`${part} select`, "4");
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  // Nothing has version 3 now, and 1 is only in what undo goes back to.
  await wall.call("flow/engine:calls.removeOldVersions");
  await wall.call("flow/kitchen:calls.saveDraft", { drawing: { nodes: [{ id: "n2", x: 330, y: 0, type: "flow.script.step-counter@1", settings: {} }], links: [] } });
  // The drawing before has two nodes, and a problem of its own.
  await page.waitUntil("the new drawing", `document.querySelectorAll("[data-node]").length === 1 && document.querySelector("[data-node] .problem") !== null`);
  await page.click("[data-node] .head");
  await page.waitFor(`${part} select`);
  await page.choose(`${part} select`, "4");
  await page.waitFor("[data-node] .head", "Version 4");
});

test("a type that no flow has can be removed, and its window does not come back with another of the same name", async () => {
  const { page, wall, count } = flows;
  const make = () => wall.call("flow/engine:calls.createScriptType", { name: "Spare", category: "Audio", version: { code: code(1) } });
  await make();
  await page.click("[role=tab]", "Blocks");
  await page.click('[aria-label="About the type Spare"]');
  await page.waitFor(dialog, "No flow has it");
  await page.click(`${dialog} footer button`, "Remove the type");
  await page.click(`${dialog} footer button`, "Remove it");
  await page.waitUntilGone(".left-panel .entry", "Spare");
  await page.waitUntilGone("dialog");
  await make();
  await page.waitFor(".left-panel .entry", "Spare");
  expect(await count("dialog")).toBe(0);
});

test("on a phone everything is large enough for a finger, and can be read", async () => {
  const { page } = flows;
  await page.resize(390, 844);
  await page.waitUntilGone(".toolbar button", "Deploy");
  // A phone shows what runs, and not the draft with one node, also when the draft was being saved as the page became narrow.
  await page.waitUntil("the drawing that runs", `document.querySelectorAll("[data-node]").length === 2`);
  // The drawing can be enlarged with two fingers, and its ports with it.
  const tooSmall = async () => (await findTooSmall(page)).filter((found) => !found.startsWith("port "));
  expect(await tooSmall()).toEqual([]);
  await page.click("button", "Show all");
  await page.standStill();
  await page.click(`${node("Pulse counter")} .head`);
  await page.click("button", "Show the right panel");
  await page.waitFor(`${part} .name`);
  expect(await tooSmall()).toEqual([]);
  await page.click(`${part} .name`);
  await page.waitFor(`${dialog} li`);
  expect(await tooSmall()).toEqual([]);
  expect(await page.evaluate(`document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth`)).toBe(true);
  for (const colours of ["dark", "light"] as const) {
    await page.imitateDevice(colours);
    await page.standStill();
    expect(await findUnreadable(page)).toEqual([]);
  }
});
