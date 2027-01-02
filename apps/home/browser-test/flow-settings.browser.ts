// @plugins explorer, flow
import { afterAll, beforeAll, expect, test } from "bun:test";
import { node, openPanelTab, port, renameSelected, shownBox, startFlowHome, waitForCode, writeCode, type FlowHome } from "./flow-home.ts";
import { addReader } from "./home.ts";
import { findTooSmall, findUnreadable } from "@f1/browser-test";

// What is selected in a flow is described and changed on the right. The flow is there already: a button on the wall switches a lamp, through a toggle.
let flows: FlowHome;

beforeAll(async () => {
  flows = await startFlowHome();
  const nodes = [
    { id: "n1", x: 0, y: 0, object: "wall/button", name: "Wall button" },
    { id: "n2", x: 330, y: 0, type: "flow.toggle@1", settings: {} },
    { id: "n3", x: 660, y: 0, object: "wall/lamp", name: "Desk lamp" },
  ];
  const links = [
    { id: "l1", from: { node: "n1", port: "outputs.pressed" }, to: { node: "n2", port: "calls.toggle" } },
    { id: "l2", from: { node: "n2", port: "outputs.on" }, to: { node: "n3", port: "inputs.on" } },
  ];
  const flow = await flows.wall.call("flow/engine:calls.create", { name: "Hall light" });
  await flows.wall.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes, links } });
  await flows.wall.call(`${flow}:calls.deploy`);
  await flows.page.click(".tree .name", "Hall light");
  await flows.page.waitFor(node("Desk lamp"));
});

afterAll(async () => {
  await flows.home.stop();
});

test("the ports of a toggle are listed on the right, and their values when it runs", async () => {
  const { page, wall, asked } = flows;
  await page.click(`${node("Toggle")} .head`);
  await openPanelTab(page, "Node");
  await page.waitFor(".details .port", "Is on");
  await page.waitFor(".details .port", "Tells the toggle how it really is");
  await page.waitFor(".details .port", "Turn off");
  await wall.call("flow/hall-light/n2:calls.turnOn");
  await page.waitFor('.details .port .value', "true");
  await wall.call("flow/hall-light/n2:calls.turnOff");
  await page.waitFor('.details .port .value', "false");
  // The tests after this one count from the beginning.
  asked.length = 0;
});

test("an input has a default value while nothing is linked to it, and the node shows it", async () => {
  const { page, flowGraph, untilSaved, untilDeployed, add } = flows;
  await add("Blocks", "Compare");
  await openPanelTab(page, "Settings");
  await page.type('[aria-label="Default value of Value"]', "7");
  await page.press("Enter");
  await page.waitFor(`${node("Compare")} .input .value`, "= 7");
  await untilSaved();
  expect((await flowGraph("draft")).nodes.at(-1)).toMatchObject({ values: { value: 7 } });
  await page.type('[aria-label="Default value of Value"]', " ");
  await page.press("Enter");
  await page.waitUntil("the default value to be gone", `document.querySelector(${JSON.stringify(`${node("Compare")} .input .value`)}).textContent === ""`);
  await page.click(`${node("Toggle")} .head`);
  await page.waitFor('.details section[aria-label="Default values"] select[aria-label="Default value of Is on"]');
  await page.click(".toolbar button", "Discard");
  await untilDeployed();
});

test("a time is written in 24 hours whatever the browser speaks, and what is no time is taken back", async () => {
  const { page, flowGraph, untilSaved, untilDeployed, add } = flows;
  await add("Blocks", "Schedule");
  await openPanelTab(page, "Settings");
  const field = `document.querySelector('[aria-label="From"]')`;
  const write = async (text: string) => {
    await page.evaluate(`${field}.select()`);
    await page.type('[aria-label="From"]', text);
    await page.press("Enter");
  };
  await page.waitFor('[aria-label="From"]');
  await write("1830");
  await page.waitUntil("the time as F1 writes it", `${field}.value === "18:30"`);
  await write("6 PM");
  await page.waitUntil("the time before", `${field}.value === "18:30"`);
  await untilSaved();
  expect((await flowGraph("draft")).nodes.at(-1)!.settings).toMatchObject({ from: "18:30" });
  await page.click(".toolbar button", "Discard");
  await untilDeployed();
});

test("settings are changed on the right, and what is wrong is said in words", async () => {
  const { page, flowGraph, untilSaved, add } = flows;
  await add("Blocks", "Compare");
  await page.waitFor('[aria-label="This"]');
  // It has not been deployed yet.
  await openPanelTab(page, "Node");
  await page.waitFor(".details .port", "Became true");
  await openPanelTab(page, "Settings");
  await page.type('[aria-label="This"]', "25");
  await page.press("Enter");
  await page.choose('select[aria-label="Type of value"]', "Text");
  await page.waitFor('input[type="text"][aria-label="This"]');
  await page.type('[aria-label="This"]', "party");
  await untilSaved();
  expect((await flowGraph("draft")).nodes.at(-1)!.settings).toEqual({ valueType: "string@1", with: "party" });
  await renameSelected(page, "node", "Is it a party?");
  await page.waitFor(node("Is it a party?"));
  await add("Blocks", "Script");
  // It begins with a template that can be edited, and an example comes where it belongs.
  await waitForCode(page, "inputs.input1.onChange((value) => {");
  await page.click(".guide summary");
  await page.click(".guide button", "Insert: Set output1");
  await waitForCode(page, "function setup() {\n  outputs.output1.value = 1;\n");
  await page.press("z", "Control");
  await page.type('[aria-label="Name of output1"]', "not good");
  await page.press("Enter");
  await page.waitFor(".details .problem", '"not good" cannot be the name of a port');
  await add("Blocks", "Delay");
  await page.type('[aria-label="Wait before it becomes true"]', "-5");
  await page.press("Enter");
  await page.waitFor(".details .problem", "below the lowest value");
  await page.waitFor(`${node("Delay")}.wrong`);
  await page.click(".toolbar button", "Deploy");
  await page.waitFor(".notice", "below the lowest value");
  // The one before still runs.
  expect((await flowGraph("deployed")).nodes).toHaveLength(3);
});

/** Its fifth line fails when it is called. */
const script = (call: string) => `function setup() {\n  calls.${call}.onCall(() => {\n    outputs.total.value = 1; log("Called");\n\n    missing();\n  });\n}`;

test("a script has ports and code, writes in its log, and says on which line it failed", async () => {
  const { page, button, count, untilDeployed, untilLinks, link } = flows;
  await page.click(".details button", "Remove");
  await page.waitUntilGone(node("Delay"));
  await page.click(`${node("Script")} .head`);
  await page.type('[aria-label="Name of output1"]', "total");
  await page.press("Enter");
  await page.waitFor(port("Script", "outputs.total"));
  await page.click("button", "Add to Calls");
  await page.waitFor(port("Script", "calls.call1"));
  await page.choose('select[aria-label="Type of call1"]', "Nothing");
  await writeCode(page, script("call1"));
  await page.click("button", "Show all");
  await page.standStill();
  await link(port("Wall button", "outputs.pressed"), port("Script", "calls.call1"));
  await untilLinks(3);
  // A link follows the port to its new name, and so does the code.
  await page.click(`${node("Script")} .head`);
  await page.type('[aria-label="Name of call1"]', "ring");
  await page.press("Enter");
  await page.waitFor(port("Script", "calls.ring"));
  expect(await count("[data-link]")).toBe(3);
  await waitForCode(page, script("ring"));
  await page.click(".toolbar button", "Deploy");
  await untilDeployed();
  await openPanelTab(page, "Log");
  button.emit("pressed");
  await page.waitFor('[aria-label="Log"] li', "Called");
  await page.waitFor(".details .problem", "missing is not defined");
  expect(await page.evaluate(`document.querySelector(".details .problem").textContent`)).toBe("Line 5: missing is not defined");
  await page.waitFor(`${node("Script")} .problem`);
});

test("an object shows its main ports and those with a link, a button shows the rest, and the user can choose others", async () => {
  const { page, count, flowGraph, untilSaved } = flows;
  await page.click(`${node("Desk lamp")} .head`);
  expect(await count(port("Desk lamp", "inputs.b"))).toBe(0);
  await page.click(`${node("Desk lamp")} button`, "1 more");
  await page.waitFor(port("Desk lamp", "inputs.b"));
  await page.click(`${node("Desk lamp")} button`, "Show fewer ports");
  await page.waitUntilGone(port("Desk lamp", "inputs.b"));
  await openPanelTab(page, "Node");
  await page.click(shownBox("B, input"));
  await page.waitFor(port("Desk lamp", "inputs.b"));
  await untilSaved();
  expect((await flowGraph("draft")).nodes.find(({ name }) => name === "Desk lamp")).toMatchObject({ shown: ["inputs.b"] });
});

test("any port can be hidden, also of a block, but not one with a link", async () => {
  const { page, count, flowGraph, untilSaved } = flows;
  const ofLamp = async () => (await flowGraph("draft")).nodes.find(({ name }) => name === "Desk lamp");
  expect(await count(port("Desk lamp", "outputs.on"))).toBe(1);
  await page.click(shownBox("On, output"));
  await page.waitUntilGone(port("Desk lamp", "outputs.on"));
  await untilSaved();
  while (!(await ofLamp())?.hidden) await Bun.sleep(10);
  expect(await ofLamp()).toMatchObject({ hidden: ["outputs.on"], shown: ["inputs.b"] });
  await page.click(shownBox("On, output"));
  await page.waitFor(port("Desk lamp", "outputs.on"));
  await page.click(`${node("Toggle")} .head`);
  await page.waitFor('.details label[title^="It has a link"] input[aria-label="Toggle, call"]:disabled:checked');
  await page.click(shownBox("Turn off, call"));
  await page.waitUntilGone(port("Toggle", "calls.turnOff"));
  // It can still be chosen again.
  await page.click(shownBox("Turn off, call"));
  await page.waitFor(port("Toggle", "calls.turnOff"));
});

test("one button hides all ports without a link, and another brings back the usual ones", async () => {
  const { page, count } = flows;
  await page.click(`${node("Toggle")} .head`);
  await page.click(".details button", "Hide unlinked");
  await page.waitUntilGone(port("Toggle", "calls.turnOff"));
  expect(await count(`${node("Toggle")} [data-port]`)).toBeGreaterThan(0);
  expect(await count(`${node("Toggle")} .more`)).toBe(0);
  await page.click(".details button", "Show the usual");
  await page.waitFor(port("Toggle", "calls.turnOff"));
  await page.click(`${node("Desk lamp")} .head`);
});

test("a checkbox at the flow graph hides the ports without a link on all nodes, whatever has been chosen for each", async () => {
  const { page, count, flowGraph } = flows;
  // What the test before this one changed last.
  await flows.untilSaved();
  const before = await flowGraph("draft");
  const hide = ".corner input[type=checkbox]";
  const shown = await count("[data-port]");
  await page.click(hide);
  await page.waitUntil("only the ports with links", `document.querySelectorAll("[data-port]").length < ${shown}`);
  expect(await count("[data-node] .more")).toBe(0);
  expect(await count("[data-link]")).toBeGreaterThan(0);
  // What is chosen for a node counts again afterwards, so it can be chosen meanwhile.
  await page.waitFor(".details .hint", "Hide unlinked ports");
  expect(await count(`${shownBox("On, output")}:checked`)).toBe(1);
  // It is a part of the flow, so that every browser shows it, and it can be undone.
  await flows.untilSaved();
  expect(await flowGraph("draft")).toEqual({ ...before, hidesUnlinked: true } as never);
  await page.click('[aria-label="Undo"]');
  await page.waitUntil("all as before", `document.querySelectorAll("[data-port]").length === ${shown}`);
  expect(await page.evaluate(`document.querySelector("${hide}").checked`)).toBe(false);
});

test("discarding goes back to what runs, and a change from another browser is noticed", async () => {
  const { page, wall, count, flowGraph, untilDeployed } = flows;
  await page.click(".toolbar button", "Discard");
  await untilDeployed();
  await page.waitUntilGone(port("Desk lamp", "inputs.b"));
  expect(await count(".notice")).toBe(0);
  const now = await flowGraph("deployed");
  await wall.call("flow/hall-light:calls.saveDraft", { flowGraph: { nodes: now.nodes.map((each) => (each.name === "Desk lamp" ? { ...each, name: "Other lamp" } : each)), links: now.links } });
  await page.waitFor(".notice", "changed in another window");
  await page.waitFor(node("Other lamp"));
  await page.click(".toolbar button", "Discard");
  await page.waitFor(node("Desk lamp"));
});

test("a link says what it carried, and the keys work also when the button that was clicked is gone", async () => {
  const { page, untilLinks } = flows;
  await page.click("button", "Show all");
  await page.standStill();
  await page.evaluate(`document.querySelector("[data-link]").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, pointerId: 1 }))`);
  await page.waitFor(".details dd", "Wall button");
  await page.waitFor(".details dd", "That it happened");
  await page.click("button", "Remove");
  await untilLinks(2);
  await page.press("z", "Control");
  await untilLinks(3);
});

test("on a phone, a flow can be looked at and moved around, but not changed", async () => {
  const { page, count, placeOf, flowGraph, untilDeployed } = flows;
  await page.click(".toolbar button", "Discard");
  await untilDeployed();
  await page.resize(390, 800);
  await page.waitUntilGone(".toolbar button", "Undo");
  await page.click("button", "Show all");
  await page.standStill();
  await page.waitFor(`${node("Toggle")} .value`, "true");
  expect(await count("button[data-port]")).toBe(0);
  const before = await placeOf(node("Toggle"));
  await page.holdMouse(`${node("Toggle")} .head`);
  await page.moveMouse({ x: 40, y: 40 });
  await page.letGoOfMouse();
  const [toggle, now] = [await placeOf(node("Toggle")), await flowGraph("deployed")];
  expect([Math.round(toggle.x - before.x), Math.round(toggle.y - before.y)]).toEqual([40, 40]);
  expect(await flowGraph("deployed")).toEqual(now);
  expect(await findTooSmall(page)).toEqual([]);
  const zoom = async () => parseInt(await page.evaluate(`document.querySelector(".percent").textContent`));
  const small = await zoom();
  await page.pinch(".canvas", 2);
  await page.waitUntil("the flow graph to be twice as large", `Math.abs(parseInt(document.querySelector(".percent").textContent) - ${small * 2}) <= 2`);
  await page.resize(1440, 860);
  await page.waitFor(".toolbar button", "Undo");
});

test("somebody who may only read can look at everything, and change nothing", async () => {
  const { page, wall, count } = flows;
  const own = `client/${await page.evaluate(`localStorage.getItem("f1.name")`)}`;
  // F1 keeps the last browser that is an administrator.
  await flows.home.openAsAdministrator();
  await wall.call(`${own}:calls.setRole`, { role: await addReader(wall, "flow") });
  await page.waitUntilGone(".toolbar button", "Undo");
  await page.click(`${node("Script")} .head`);
  await page.waitFor("textarea");
  expect(await count(".details input:enabled, .details textarea:enabled, .details select:enabled, .left-panel [role=tab], .tree .icon, .tree summary, .tree .new, button[data-port]")).toBe(0);
  await page.press("Delete");
  await page.press("ArrowRight");
  expect(await count(node("Script"))).toBe(1);
  await wall.call(`${own}:calls.setRole`, { role: "role/developer" });
  await page.waitFor(".toolbar button", "Undo");
  expect(await count(".notice")).toBe(0);
});

test("an object is shown in the Explorer with a click", async () => {
  const { page } = flows;
  await page.click("button", "Show all");
  await page.standStill();
  await page.click(`${node("Desk lamp")} .head`);
  await page.click(".details button", "Show in the Explorer");
  await page.waitFor(".object header h2", "Desk lamp");
  await page.goBack();
  await page.waitFor(node("Desk lamp"));
});

test("everything can be read, in two themes", async () => {
  const { page } = flows;
  for (const theme of ["Violet", "Night"]) {
    await page.click("header button", "Theme");
    await page.click("fieldset label", theme);
    await page.press("Escape");
    // Each selection shows something else on the right.
    for (const title of ["Script", "Desk lamp"]) {
      await page.click(`${node(title)} .head`);
      await page.standStill();
      expect(await findUnreadable(page)).toEqual([]);
    }
  }
});

test("an object that is gone is still drawn, and both the node and the link to it say what is wrong", async () => {
  const { page, wall } = flows;
  await wall.patch("wall/lamp", null);
  await page.waitFor(`${node("Desk lamp")}.wrong`);
  await page.waitFor("[data-link].wrong");
  await page.press("Escape");
  await page.waitFor('[aria-label="Problems"] button', "It does not exist right now");
  await page.click('[aria-label="Problems"] button', "Link to Desk lamp");
  await page.waitFor(".details .problem", "wall/lamp");
});
