// @plugins explorer, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, renameSelected, startFlowHome, type FlowHome } from "./flow-home.ts";
import { findUnreadable } from "@f1/browser-test";

// A device in a flow is replaced by another one, and its links follow.
let flows: FlowHome;
const dialog = "dialog[open]";
const state = (valueType = "boolean@1") => ({ portType: "state", valueType });
const linksOf = async () => (await flows.flowGraph("draft")).links.map(({ from, to }) => [from, to].map((end) => Object.values(end).join(".")).join(" > "));

beforeAll(async () => {
  flows = await startFlowHome();
  const { wall, page } = flows;
  wall.announce("spot", { type: ["lamp@1"], name: "Spot", tags: { room: ["Hall"] }, definition: { inputs: { on: state(), text: state("string@1") } } } as never);
  wall.announce("plug", { type: ["plug@1"], name: "Plug", definition: { inputs: { power: state(), light: state() } } } as never);
  const nodes = [
    { id: "n1", x: 0, y: 0, object: "wall/button", name: "Wall button" },
    { id: "n2", x: 330, y: 0, object: "gone/lamp", name: "Old lamp", described: { type: ["lamp@1"], room: ["Attic"], definition: { inputs: { on: state() } } } },
    { id: "n3", x: 330, y: 200, object: "gone/lamp", name: "Old lamp" },
  ];
  const links = [
    { id: "l1", from: { node: "n1", port: "outputs.held" }, to: { node: "n2", port: "inputs.on" } },
    { id: "l2", from: { node: "n1", port: "outputs.held" }, to: { node: "n3", port: "inputs.on" } },
  ];
  await wall.call("flow/engine:calls.create", { name: "Hall light" });
  await wall.call("flow/hall-light:calls.saveDraft", { flowGraph: { nodes, links } });
  await page.click(".tree .name", "Hall light");
  await page.waitFor(`${node("Old lamp")} .head`, "Attic");
});

afterAll(async () => {
  await flows.home.stop();
});

test("a device that is gone is replaced by one of the same type, in all its nodes, and its links follow", async () => {
  const { page, count } = flows;
  await page.click('[data-node="n2"] .head');
  await page.waitFor(".details .problem", "“Replace” moves its links");
  await page.click(".details button", "Replace …");
  await page.waitFor(`${dialog} [aria-label="Same type"] .entry`, "Spot");
  await page.waitFor(`${dialog} .entry`, "All 2 links follow");
  expect(await page.evaluate(`[...document.querySelectorAll('${dialog} [aria-label="Same type"] strong')].map((name) => name.textContent)`)).toEqual(["Desk lamp", "Spot"]);
  expect(await findUnreadable(page)).toEqual([]);
  await page.type(`${dialog} input[type=search]`, "hall");
  await page.waitUntilGone(`${dialog} .entry`, "Desk lamp");
  await page.click(`${dialog} .entry`, "Spot");
  await page.waitUntilGone("dialog");
  expect(await count(node("Spot"))).toBe(2);
  expect(await count(".notice")).toBe(0);
  await flows.untilSaved();
  expect(await linksOf()).toEqual(["n1.outputs.held > n2.inputs.on", "n1.outputs.held > n3.inputs.on"]);
});

test("a link that finds no port is marked, and another port can be chosen for it", async () => {
  const { page, count, untilSaved } = flows;
  await page.click(".details button", "Replace …");
  await page.click(`${dialog} label`, "Replace it in all 2 nodes");
  await page.click(`${dialog} .entry`, "Plug");
  await page.waitFor(".notice", "One link found no port on “Plug”");
  expect([await count(node("Plug")), await count(node("Spot"))]).toEqual([1, 1]);
  // A click beside the flow graph shows the flow, with everything that is wrong in it.
  await page.press("Escape");
  await page.click('[aria-label="Problems"] button', "“Plug” has no such port");
  await page.choose('.details select[aria-label="Another port on Plug"]', "Light");
  await page.waitUntilGone(".details .problem");
  await untilSaved();
  await page.waitUntil("the draft to be saved", `document.querySelector(".toolbar .status").textContent === "Not deployed"`);
  expect(await linksOf()).toContain("n1.outputs.held > n2.inputs.light");
  await page.click(".toolbar button[aria-label=Undo]");
  await page.click(".toolbar button[aria-label=Undo]");
  await page.waitUntil("both to be spots again", `document.querySelectorAll('${node("Spot")}').length === 2`);
});

/** What the panel on the right begins with. */
const heading = () => flows.page.evaluate(`(() => { const [first] = document.querySelector(".details").children; return [first.querySelector("h2").textContent, first.querySelector(".type")?.textContent.trim()]; })()`);

test("the panel begins with the name of the node and what it is, if that is something else", async () => {
  const { page, add } = flows;
  await page.click('[data-node="n2"] .head');
  await page.waitFor(".details .type", "Lamp");
  expect(await heading()).toEqual(["Spot", "Lamp, Hall"]);
  await add("Blocks", "Toggle");
  await page.waitFor(".details h2", "Toggle");
  expect(await heading()).toEqual(["Toggle", null]);
  await renameSelected(page, "node", "Party");
  await page.waitFor(node("Party"));
  expect(await heading()).toEqual(["Party", "Toggle"]);
  // Without a name, it is called what it is.
  await renameSelected(page, "node", " ");
  await page.waitFor(node("Toggle"));
  expect(await heading()).toEqual(["Toggle", null]);
  // Escape leaves the name as it was, and the node selected.
  await page.click('[aria-label="Change the name of the node"]');
  await page.type('[aria-label="Name of the node"]', "Mistake");
  await page.press("Escape");
  expect(await heading()).toEqual(["Toggle", null]);
  // What was written is also kept when something else is clicked.
  await page.click('[aria-label="Change the name of the node"]');
  await page.type('[aria-label="Name of the node"]', "Other");
  await page.click('[data-node="n2"] .head');
  await page.waitFor(node("Other"));
  await page.waitFor(".details h2", "Spot");
});

test("a device is replaced in the other flows too, in their drafts", async () => {
  const { page, wall, count } = flows;
  const draftOf = async (flow: string) => ((await wall.get(`flow/${flow}:outputs.draft`)) as { value: any }).value;
  const nodes = [{ id: "n1", x: 0, y: 0, object: "wall/button", name: "Wall button" }, { id: "n2", x: 330, y: 0, object: "wall/spot", name: "Spot" }];
  const links = [{ id: "l1", from: { node: "n1", port: "outputs.held" }, to: { node: "n2", port: "inputs.on" } }];
  for (const name of ["Garden", "Kitchen", "Empty"]) await wall.call("flow/engine:calls.create", { name });
  for (const flow of ["garden", "kitchen"]) await wall.call(`flow/${flow}:calls.saveDraft` as never, { flowGraph: { nodes, links } } as never);
  await wall.call("flow/garden:calls.deploy" as never);
  await page.click('[data-node="n2"] .head');
  await page.click(".details button", "Replace …");
  await page.waitFor(`${dialog} label`, "Also in 2 other flows");
  await page.waitFor(`${dialog} label`, "Garden, Kitchen");
  // Nothing happens in another flow unless the user chooses it.
  expect(await page.evaluate(`document.querySelector('${dialog} .others input').checked`)).toBe(false);
  await page.waitFor(`${dialog} .entry`, "All 2 links follow");
  await page.click(`${dialog} .others`);
  await page.waitFor(`${dialog} .entry`, "All 4 links follow");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click(`${dialog} .entry`, "Desk lamp");
  await page.waitFor(".notice", "Also replaced in the drafts of Garden and Kitchen");
  expect(await count(node("Desk lamp"))).toBe(2);
  for (const flow of ["garden", "kitchen"]) {
    expect((await draftOf(flow)).nodes[1]).toEqual({ id: "n2", x: 330, y: 0, object: "wall/lamp", name: "Desk lamp" });
    expect((await draftOf(flow)).links).toEqual(links);
  }
  // What runs is as it was.
  expect(((await wall.get("flow/garden:outputs.deployed")) as { value: any }).value.nodes[1].object).toBe("wall/spot");
  expect(draftOf("empty")).rejects.toThrow("does not exist");
});
