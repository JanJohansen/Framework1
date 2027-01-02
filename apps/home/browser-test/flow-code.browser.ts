// @plugins flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, openPanelTab, pasteCode, port, shownCode, startFlowHome, waitForCode, writeCode, type FlowHome } from "./flow-home.ts";
import { findUnreadable } from "@f1/browser-test";

// The code of a script is written in an editor that knows its ports. There is a flow with a lamp and two scripts.
let flows: FlowHome;

const suggestion = ".suggest-widget.visible .monaco-list-row";
const underlined = ".monaco-editor .squiggly-error";
const good = "function setup() {\n  outputs.total.value = 1;\n}\n";
const wrong = 'function setup() {\n  outputs.total.value = "one";\n}\n';
const large = "dialog[open].large";
/** What has been loaded of the editor. */
const loaded = `performance.getEntriesByType("resource").map(({ name }) => name).filter((name) => /script-editor|worker/.test(name))`;

beforeAll(async () => {
  flows = await startFlowHome();
  const settings = { inputs: [{ name: "step", valueType: "number@1" }], outputs: [{ name: "total", valueType: "number@1" }], code: good };
  const nodes = [
    { id: "n1", x: 0, y: 0, type: "flow.script@1", name: "Counter", settings },
    { id: "n2", x: 330, y: 0, object: "wall/lamp", name: "Desk lamp" },
    { id: "n3", x: 0, y: 260, type: "flow.script@1", name: "Second", settings },
  ];
  const flow = await flows.wall.call("flow/engine:calls.create", { name: "Hall light" });
  await flows.wall.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes, links: [] } });
  await flows.wall.call(`${flow}:calls.deploy`);
  await flows.page.click(".tree .name", "Hall light");
  await flows.page.waitFor(node("Desk lamp"));
});

afterAll(async () => {
  await flows.home.stop();
});

test("the editor is loaded when a script is selected, and not before", async () => {
  const { page, count } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  await page.waitUntil("the lamp on the right", `document.querySelector(".details h2")?.textContent === "Desk lamp"`);
  expect(await page.evaluate(loaded)).toEqual([]);
  await page.click(`${node("Counter")} .head`);
  await waitForCode(page, "outputs.total.value = 1;");
  expect((await page.evaluate(loaded)).length).toBeGreaterThan(0);
  expect(await count(".details textarea[id]")).toBe(0);
});

test("it suggests the ports of the script and what they can do, also a port that has just been added", async () => {
  const { page } = flows;
  await writeCode(page, "outputs");
  await page.insert(".");
  await page.waitFor(suggestion, "total");
  // Escape closes the list and nothing else.
  await page.press("Escape");
  await page.waitUntilGone(suggestion);
  await page.waitFor(`${node("Counter")}.selected`);
  await page.click("button", "Add to Outputs");
  await page.waitFor(port("Counter", "outputs.output1"));
  await writeCode(page, "outputs.output1");
  await page.insert(".");
  await page.waitFor(suggestion, "value");
  await page.press("Escape");
  await page.click("button", "Remove output1");
});

test("an input that the code uses before it is added is no mistake when it has been added, and can be deployed", async () => {
  const { page, untilDeployed } = flows;
  const mark = `${node("Counter")} .mistake`;
  await page.click("button", "Add to Inputs");
  await page.waitFor(port("Counter", "inputs.input1"));
  // The name is so close to the other one that TypeScript points at where that one is declared.
  await writeCode(page, "function setup() {\n  inputs.input2.onChange((value) => log(value));\n}\n");
  await page.waitFor(mark, "Property 'input2' does not exist");
  await page.click("button", "Add to Inputs");
  await page.waitFor(port("Counter", "inputs.input2"));
  await page.waitUntilGone(mark);
  await page.waitUntilGone(underlined);
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  // Also when one is taken away again.
  await page.click("button", "Remove input2");
  await page.waitFor(mark, "Property 'input2' does not exist");
  await writeCode(page, good);
  await page.waitUntilGone(mark);
  await page.click("button", "Remove input1");
});

test("a mistake is underlined until it is corrected", async () => {
  const { page } = flows;
  await writeCode(page, wrong);
  await page.waitFor(underlined);
  await writeCode(page, good);
  await page.waitUntilGone(underlined);
});

test("a mistake is shown at the node and in the list of problems, also when something else is selected, and the flow can be deployed", async () => {
  const { page, count, untilDeployed } = flows;
  const mark = `${node("Counter")} .mistake`;
  await writeCode(page, `${wrong}\nmissing;\n`);
  await page.waitFor(mark, "Line 2: Type 'string' is not assignable to type 'number'. There is 1 more");
  expect(await count(`${node("Counter")}.wrong`)).toBe(0);
  await page.click(`${node("Desk lamp")} .head`);
  await page.waitFor(mark);
  await page.press("Escape");
  await page.waitFor('[aria-label="Problems"] button', "Line 2: Type 'string'");
  expect(await findUnreadable(page)).toEqual([]);
  await page.click('[aria-label="Problems"] button', "Counter");
  await waitForCode(page, "missing;");
  await writeCode(page, wrong);
  await page.waitUntilGone(mark, "1 more");
  await page.waitFor(mark, "Line 2");
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  // Now it runs, and what it says itself takes the place of the mark.
  await page.waitFor(`${node("Counter")} .problem`, "Line 2");
  await writeCode(page, good);
  await page.waitUntilGone(mark);
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await page.waitUntilGone(`${node("Counter")} .problem`);
  // Also when the user leaves before it has been checked, and the next script has other ports.
  await writeCode(page, wrong);
  await page.click(`${node("Second")} .head`);
  await waitForCode(page, good.trim());
  await page.waitFor(mark, "Line 2");
  await page.click(`${node("Counter")} .head`);
  await waitForCode(page, "one");
  await writeCode(page, good);
  await page.waitUntilGone(mark);
  await page.click(`${node("Second")} .head`);
  await page.waitUntilGone(".details textarea[id]");
  await page.click(`${node("Counter")} .head`);
  await waitForCode(page, good.trim());
  // The other script has no mistake.
  expect(await count(".node .mistake")).toBe(0);
});

test("the large window has the ports, the code and the log, and the same editor as the panel", async () => {
  const { page, wall, count, placeOf, untilDeployed } = flows;
  await writeCode(page, "let kept;\n");
  await pasteCode(page, 'function setup() {\n  log("Began");\n}\n');
  await waitForCode(page, "Began");
  await page.click(".details button", "Large window");
  await page.waitFor(`${large} .monaco-editor`);
  await waitForCode(page, "let kept;");
  // The three are beside each other, and fill the window.
  const [ports, code, log] = [await placeOf(`${large} [aria-label="Name of total"]`), await placeOf(`${large} section[aria-label="Code"]`), await placeOf(`${large} [aria-label="Log"]`)];
  expect(ports.x).toBeLessThan(code.x);
  expect(code.x).toBeLessThan(log.x);
  expect(Math.abs(code.y - log.y)).toBeLessThan(40);
  // The editor has the focus, and what was done before can be undone.
  await page.press("z", "Control");
  await page.waitUntil("the last change to be undone", `!${shownCode}.includes("Began")`);
  await page.press("y", "Control");
  await waitForCode(page, "Began");
  await page.click(`${large} button`, "Deploy");
  await page.waitFor(`${large} [aria-label="Log"] li`, "Began");
  // Escape closes the suggestions first.
  await writeCode(page, "outputs");
  await page.insert(".");
  await page.waitFor(suggestion, "total");
  await page.press("Escape");
  await page.waitUntilGone(suggestion);
  expect(await count(large)).toBe(1);
  await page.press("Escape");
  await page.waitUntilGone(large);
  await waitForCode(page, "outputs.");
  await openPanelTab(page, "Log");
  await page.waitFor('.details [aria-label="Log"] li', "Began");
  await openPanelTab(page, "Script");
  await writeCode(page, 'function setup() {\n  inputs.step.onSet(() => { throw new Error("Too much"); });\n}\n');
  await page.click(".details button", "Large window");
  await page.click(`${large} button`, "Deploy");
  await untilDeployed();
  await wall.patch("flow/hall-light/n1", { inputs: { step: { value: 1 } } });
  await page.waitFor(`${large} .problem`, "Too much");
  expect((await placeOf(`${large} .problem`)).y).toBeLessThan((await placeOf(`${large} [aria-label="Log"]`)).y);
  expect(await findUnreadable(page)).toEqual([]);
});

test("the address says that the large window is open, and leads to it when the panel is closed too", async () => {
  const { page } = flows;
  const untilHash = (wanted: string) => page.waitUntil(`the address ${wanted}`, `decodeURIComponent(location.hash).replace(/:seen=.*/, "") === ${JSON.stringify(wanted)}`);
  await untilHash("#/flow/hall-light:selected=n1:tab=script:window=large");
  await page.click(`${large} [aria-label="Close"]`);
  await page.waitUntilGone(large);
  await untilHash("#/flow/hall-light:selected=n1:tab=script");
  await page.click("button", "Hide the right panel");
  await page.waitUntilGone(".details");
  const address = `${flows.home.address}/#/flow/hall-light:selected=n1:window=large`;
  await page.goTo(address);
  await page.reload();
  await page.waitFor(`${large} .monaco-editor`);
  // Enter must not deploy the flow by accident.
  expect(await page.evaluate("document.activeElement.tagName")).toBe("H2");
  // The panel is as the user left it afterwards.
  await page.click(`${large} [aria-label="Close"]`);
  await page.waitUntilGone(large);
  await page.waitUntilGone(".details");
  await page.click("button", "Show the right panel");
  // A node that is not a script has no such window.
  const follow = (to: string) => page.evaluate(`void (location.href = ${JSON.stringify(to)})`);
  await follow(address.replace("n1", "n2"));
  await page.waitUntil("the lamp on the right", `document.querySelector(".details h2")?.textContent === "Desk lamp"`);
  expect(await flows.count(large)).toBe(0);
  await follow(address);
  await page.waitFor(`${large} .monaco-editor`);
});

test("in a narrower window, the log is below the code", async () => {
  const { page, placeOf } = flows;
  await page.resize(1000, 800);
  await page.waitUntil("the log to be below", `(() => { const [code, log] = ['${large} .monaco-editor', '${large} [aria-label="Log"]'].map((each) => document.querySelector(each).getBoundingClientRect()); return log.top >= code.bottom && Math.abs(log.left - code.left) < 40; })()`);
  expect((await placeOf(large)).x).toBeGreaterThanOrEqual(0);
  await page.resize(1440, 860);
  await page.click(`${large} [aria-label="Close"]`);
  await page.waitUntilGone(large);
  await writeCode(page, good);
});

test("the code can be undone in the editor, and the keys of the flow graph do nothing there", async () => {
  const { page, count } = flows;
  await writeCode(page, wrong);
  await page.press("z", "Control");
  await waitForCode(page, good.trim());
  await page.press("Delete");
  expect(await count("[data-node]")).toBe(3);
});

test("a port that gets another name is renamed in the code, and an example is inserted where the cursor is", async () => {
  const { page, untilSaved, flowGraph } = flows;
  await writeCode(page, "let first;\n\nfunction setup() {\n  outputs.total.value = 1;\n}\n");
  await page.type('[aria-label="Name of total"]', "sum");
  await page.press("Enter");
  await waitForCode(page, "outputs.sum.value = 1;");
  await page.click(".monaco-editor .view-line", "first");
  await page.click(".guide summary");
  await page.click(".guide button", "Insert: Set sum");
  await waitForCode(page, "let first;\noutputs.sum.value = 1;\n");
  // The editor has the focus, with the cursor after the example.
  await pasteCode(page, " // here");
  await waitForCode(page, "let first;\noutputs.sum.value = 1; // here\n");
  await untilSaved();
  expect((await flowGraph("draft")).nodes.find(({ id }) => id === "n1")!.settings).toMatchObject({ code: await page.evaluate(shownCode) });
});

test("everything can be read, in two themes", async () => {
  const { page } = flows;
  await page.press("a", "Control");
  await pasteCode(page, "// Comment\nconst text = 'a';\nfunction setup() { log(text, 5, /x/, true); }\n");
  await waitForCode(page, "// Comment");
  for (const theme of ["Violet", "Night"]) {
    await page.click("header button", "Theme");
    await page.click("fieldset label", theme);
    await page.press("Escape");
    await page.standStill();
    expect(await findUnreadable(page)).toEqual([]);
  }
});

test("on a phone, the code is in a plain field and cannot be changed", async () => {
  const { page, count } = flows;
  await page.resize(390, 800);
  await page.waitUntilGone(".toolbar button", "Undo");
  await page.click("button", "Show the right panel");
  await page.waitUntil("the plain field", `document.querySelector(".details textarea")?.disabled === true`);
  expect(await count(".monaco-editor")).toBe(0);
  await page.resize(1440, 860);
  await waitForCode(page, "// Comment");
});

test("when the editor cannot be loaded, the plain field works", async () => {
  const { page, untilSaved, flowGraph } = flows;
  await page.block("*script-editor*");
  await page.reload();
  await page.click(`${node("Second")} .head`);
  await page.type(".details textarea", "function setup() { log('plain'); }");
  await page.waitUntil("the change", `document.querySelector(".details textarea").value.includes("plain")`);
  await untilSaved();
  await page.waitUntil("the draft to be saved", `document.querySelector(".toolbar .status").textContent === "Not deployed"`);
  expect(JSON.stringify((await flowGraph("draft")).nodes)).toContain("log('plain')");
  // The browser says itself that the file was refused.
  page.problems.length = 0;
});
