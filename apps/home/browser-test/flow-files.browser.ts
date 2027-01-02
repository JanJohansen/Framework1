// @plugins flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, startFlowHome, type FlowHome } from "./flow-home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// Flows and script types are saved as files, and files are read into F1.
let flows: FlowHome;
const dialog = "dialog[open]";
const state = (valueType = "boolean@1") => ({ portType: "state", valueType });
const code = (factor: number) => `function setup() { outputs.total.value = inputs.step.value * ${factor}; }`;
const content = (factor: number) => ({ inputs: [{ name: "step", valueType: "number@1" }], outputs: [{ name: "total", valueType: "number@1" }], calls: [], events: [], code: code(factor) });

/** What the page has saved, instead of the browser: the name of the file and what is in it. */
async function saved(): Promise<{ name: string; file: any }> {
  await flows.page.waitUntil("a file to be saved", "window.savedFile !== undefined");
  const { name, text } = await flows.page.evaluate("(async () => { const { name, blob } = window.savedFile; window.savedFile = undefined; return { name, text: await blob.text() }; })()");
  return { name, file: JSON.parse(text) };
}
/** Gives the page a file, as if the user had chosen it. */
async function choose(file: unknown) {
  await flows.page.evaluate(`(() => {
    const files = new DataTransfer();
    files.items.add(new File([${JSON.stringify(typeof file === "string" ? file : JSON.stringify(file))}], "x.f1.json"));
    const input = document.querySelector('input[aria-label="File to import"]');
    input.files = files.files;
    input.dispatchEvent(new Event("change"));
  })()`);
  await flows.page.waitFor(`${dialog} h2`, "Import");
}
async function menu(name: string, what: string) {
  await flows.page.click("[role=tab]", "Flows");
  await flows.page.click(".tree summary", `More for ${name}`);
  await flows.page.click(".tree [open] .menu button", what);
}
const close = async () => {
  await flows.page.click(`${dialog} .close`);
  await flows.page.waitUntilGone("dialog");
};
let exported: any;

beforeAll(async () => {
  flows = await startFlowHome();
  const { wall, page } = flows;
  const call = (name: string, given: object) => wall.call(`flow/engine:calls.${name}` as never, given as never) as unknown as Promise<string>;
  await call("createScriptType", { name: "Step counter", category: "Values", version: content(2) });
  const home = await call("addFolder", { name: "Home" });
  await call("create", { name: "Hall light", inside: home });
  await call("create", { name: "Kitchen", inside: home });
  const nodes = [
    { id: "n1", x: 0, y: 0, object: "wall/button", name: "Wall button" },
    { id: "n2", x: 330, y: 0, object: "wall/lamp", name: "Desk lamp" },
    { id: "n3", x: 330, y: 260, type: "flow.script.step-counter@1", settings: {}, values: { step: 2 } },
  ];
  const links = [{ id: "l1", from: { node: "n1", port: "outputs.held" }, to: { node: "n2", port: "inputs.on" } }, { id: "l2", from: { node: "n1", port: "outputs.warmth" }, to: { node: "n3", port: "inputs.step" } }];
  await wall.call("flow/hall-light:calls.saveDraft", { flowGraph: { nodes, links } });
  await page.click(".tree .name", "Hall light");
  await page.waitFor(node("Desk lamp"));
  await page.evaluate(`(() => {
    let blob;
    URL.createObjectURL = (given) => ((blob = given), "blob:nothing");
    HTMLAnchorElement.prototype.click = function () { window.savedFile = { name: this.download, blob }; };
  })()`);
});

afterAll(async () => {
  await flows.home.stop();
});

test("a flow is exported with the script types that it uses, and what is known about its devices", async () => {
  const { page } = flows;
  await menu("Hall light", "Export …");
  await page.waitFor(`${dialog} .content`, "1 flow and 1 script type");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click(`${dialog} button`, "Save the file");
  const { name, file } = await saved();
  expect(name).toBe("Hall light.f1.json");
  expect(file).toMatchObject({ format: "f1.export", version: 1, tree: [{ flow: "flow/hall-light" }], flows: [{ name: "Hall light" }], scriptTypes: [{ slug: "step-counter", versions: [{ number: 1 }] }] });
  // Only the ports that have links.
  expect(file.objects["wall/lamp"]).toEqual({ name: "Desk lamp", type: ["lamp@1"], definition: { inputs: { on: state() } } });
  expect(Object.keys(file.objects)).toEqual(["wall/button", "wall/lamp"]);
  await page.waitUntilGone("dialog");
  exported = file;
});

test("a folder, everything and a script type are exported too", async () => {
  const { page } = flows;
  await menu("Home", "Export …");
  await page.waitFor(`${dialog} .content`, "2 flows and 1 script type");
  await page.click(`${dialog} label`, "Include the script types");
  await page.waitUntil("only the flows to be left", `document.querySelector("dialog .content").textContent === "2 flows"`);
  await page.click(`${dialog} button`, "Save the file");
  expect((await saved()).file).toMatchObject({ tree: [{ name: "Home", items: [{ flow: "flow/hall-light" }, { flow: "flow/kitchen" }] }], scriptTypes: [] });
  await page.waitUntilGone("dialog");
  await menu("all flows", "Export everything …");
  await page.click(`${dialog} button`, "Save the file");
  const everything = await saved();
  expect(everything.name).toStartWith("F1 flows 20");
  expect([everything.file.flows.length, everything.file.scriptTypes.length]).toEqual([2, 1]);
  await page.waitUntilGone("dialog");
  await page.click("[role=tab]", "Blocks");
  await page.click('[aria-label="About the type Step counter"]');
  await page.click(`${dialog} footer button`, "Export …");
  await page.waitFor(`${dialog} h2`, "Export “Step counter”");
  await page.click(`${dialog} button`, "Save the file");
  expect((await saved()).file).toMatchObject({ flows: [], scriptTypes: [{ name: "Step counter" }] });
  await page.waitUntilGone("dialog");
});

test("a file from another home is imported: missing devices are replaced, and a type that differs is decided about", async () => {
  const { page, wall, count } = flows;
  const text = JSON.stringify(exported).replaceAll("wall/lamp", "far/lamp").replaceAll("wall/button", "far/button").replace('"Wall button","type"', '"Their button","type"').replace(JSON.stringify(code(2)), JSON.stringify(code(9)));
  await page.click("[role=tab]", "Flows");
  await choose(text);
  await page.waitFor(`${dialog} [aria-label=Flows] li`, "Hall light");
  await page.waitFor(`${dialog} h3`, "2 devices do not exist here");
  // The one with the same name is suggested.
  await page.waitFor(`${dialog} [data-missing="far/lamp"] button`, "Desk lamp");
  await page.waitFor(`${dialog} [data-missing="far/button"] button`, "Choose …");
  await page.waitFor(`${dialog} footer`, "Choose what to do with the script types");
  expect(await count(`${dialog} footer button:disabled`)).toBe(1);
  await page.choose(`${dialog} select[aria-label="What to do with Step counter"]`, "Another type");
  await page.waitFor(`${dialog} footer`, "1 device will be marked as missing");
  await page.click(`${dialog} [data-missing="far/button"] button`, "Choose …");
  await page.waitFor(`${dialog} [data-missing="far/button"] .entry`, "All 2 links follow");
  await page.click(`${dialog} [data-missing="far/button"] .entry`, "Wall button");
  await page.waitUntilGone(`${dialog} footer small`);
  await page.choose(`${dialog} select[aria-label=Folder]`, "Home");
  expect(await findUnreadable(page)).toEqual([]);
  expect(await count(".tree .name")).toBe(3);
  await page.click(`${dialog} footer button`, "Import");
  await page.waitUntilGone("dialog");
  await page.waitUntil("the new flow to be open", `location.hash === "#/flow/hall-light-2"`);
  await page.waitFor(`${node("Step counter 2")}`);
  await flows.untilLinks(2);
  const flowGraph = ((await wall.get("flow/hall-light-2:outputs.draft")) as { value: any }).value;
  expect(flowGraph.nodes.map(({ object, type }: any) => object ?? type)).toEqual(["wall/button", "wall/lamp", "flow.script.step-counter-2@1"]);
  await page.click(".toolbar button", "Deploy");
  await flows.untilDeployed();
});

test("a device can be left as missing, and is then in the flow with its ports", async () => {
  const { page, count } = flows;
  await page.click("[role=tab]", "Flows");
  await choose(JSON.stringify(exported).replaceAll("wall/lamp", "far/lamp"));
  await page.waitFor(`${dialog} [aria-label="Script types"]`, "Is here already");
  await page.click(`${dialog} [aria-label="Nothing in place of Desk lamp"]`);
  await page.click(`${dialog} footer button`, "Import");
  await page.waitUntil("the new flow to be open", `location.hash === "#/flow/hall-light-3"`);
  await page.waitFor(`${node("Desk lamp")} .problem`);
  await flows.untilLinks(2);
  expect(await count(`${node("Desk lamp")} [data-port="inputs.on"]`)).toBe(1);
});

test("a file is imported from the menu of a folder, and comes in it", async () => {
  const { page, count } = flows;
  await page.click(".tree .name", "Home");
  await page.waitUntilGone(".tree .name", "Kitchen");
  // The browser would otherwise ask for a file.
  await page.evaluate("HTMLInputElement.prototype.click = () => {}");
  await menu("Home", "Import …");
  await choose(exported);
  await page.waitUntil("the folder to be chosen", `document.querySelector('${dialog} select[aria-label=Folder]')?.selectedOptions[0]?.textContent.trim() === "Home"`);
  await page.click(`${dialog} footer button`, "Import");
  await page.waitUntil("the new flow to be open", `location.hash === "#/flow/hall-light-4"`);
  await page.waitFor('.tree li li [aria-current="page"]', "Hall light");
  // From the menu for all flows, it comes at the top again.
  await menu("all flows", "Import …");
  await choose(exported);
  await page.waitUntil("the top to be chosen", `document.querySelector('${dialog} select[aria-label=Folder]')?.selectedOptions[0]?.textContent.trim() === "At the top"`);
  expect(await count(`${dialog} [data-missing]`)).toBe(0);
  await close();
});

test("a file that is something else is refused, and one with only a type leads to the blocks", async () => {
  const { page } = flows;
  await page.click("[role=tab]", "Flows");
  for (const other of ["not JSON", { some: "thing" }]) {
    await choose(other);
    await page.waitFor(`${dialog} .problem`, "This is not a file that F1 has exported");
    await close();
  }
  await choose({ ...exported, tree: [], flows: [], objects: {}, scriptTypes: [{ ...exported.scriptTypes[0], slug: "spare", name: "Spare" }] });
  await page.click(`${dialog} footer button`, "Import");
  await page.waitFor(".left-panel .entry", "Spare");
});

test("the window fits on a phone", async () => {
  const { page } = flows;
  await page.click("[role=tab]", "Flows");
  await choose(JSON.stringify(exported).replaceAll("wall/lamp", "far/lamp").replace(JSON.stringify(code(2)), JSON.stringify(code(5))));
  await page.waitFor(`${dialog} [data-missing]`);
  await page.click(`${dialog} [data-missing] button`);
  await page.waitFor(`${dialog} .entry`);
  await page.resize(390, 844);
  await page.waitUntilGone(".handle");
  // What is in the flow graph follows its zoom.
  expect((await findTooSmall(page)).filter((found) => !/^(port|quiet more) /.test(found))).toEqual([]);
  expect(await page.evaluate(`document.querySelector("dialog").scrollWidth <= document.querySelector("dialog").clientWidth`)).toBe(true);
});
