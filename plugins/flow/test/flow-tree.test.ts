import { afterEach, beforeEach, expect, test } from "bun:test";
import { headingsAround, isHeading, moveItem, removeHeading, stepOf, withFlows, type FlowTree, type TreeItem } from "../src/types/flow-tree.ts";
import { problemOf, startFlows, type RunningFlows } from "./running-flows.ts";

// How the flows are organised in a tree of headings.

/** A tree in short form, such as `a home(office(lights heat) b)`. */
const drawn = (tree: FlowTree): string => tree.map((item) => (isHeading(item) ? `${item.name}(${drawn(item.items)})` : item.flow.replace("flow/", ""))).join(" ");
const heading = (heading: string, ...items: TreeItem[]): TreeItem => ({ heading, name: heading, items });
const flow = (name: string): TreeItem => ({ flow: `flow/${name}` });
const tree: FlowTree = [flow("a"), heading("h1", heading("h2", flow("lights"), flow("heat")), flow("b")), heading("h3")];

test("something is moved into a heading, before something else and out again, but never into itself", () => {
  expect(drawn(moveItem(tree, "flow/a", { inside: "h2", before: "flow/heat" })!)).toBe("h1(h2(lights a heat) b) h3()");
  expect(drawn(moveItem(tree, "h2", { before: "flow/a" })!)).toBe("h2(lights heat) a h1(b) h3()");
  expect(drawn(moveItem(tree, "h2", { inside: "h3" })!)).toBe("a h1(b) h3(h2(lights heat))");
  expect(moveItem(tree, "h1", { inside: "h2" })).toBeUndefined();
  expect(moveItem(tree, "h1", { inside: "h1" })).toBeUndefined();
  expect(moveItem(tree, "flow/a", { inside: "h9" })).toBeUndefined();
  expect(drawn(moveItem(tree, "flow/a", { before: "flow/a" })!)).toBe(drawn(tree));
});

test("a heading that is removed leaves what was in it where it was", () => {
  expect(drawn(removeHeading(tree, "h1")!)).toBe("a h2(lights heat) b h3()");
  expect(removeHeading(tree, "flow/a")).toBeUndefined();
});

test("flows that are gone are left out, and new ones come last", () => {
  expect(drawn(withFlows(tree, ["flow/heat", "flow/new", "flow/b"]))).toBe("h1(h2(heat) b) h3() new");
  expect(headingsAround(tree, "flow/heat")).toEqual(["h1", "h2"]);
});

test("step by step, an item goes through the whole tree and back", () => {
  const seen: string[] = [];
  let now: FlowTree = tree;
  const go = (step: "up" | "down") => {
    for (let place = stepOf(now, "flow/a", step); place; place = stepOf(now, "flow/a", step)) seen.push(drawn((now = moveItem(now, "flow/a", place)!)));
  };
  go("down");
  expect(seen).toEqual([
    "h1(a h2(lights heat) b) h3()",
    "h1(h2(a lights heat) b) h3()",
    "h1(h2(lights a heat) b) h3()",
    "h1(h2(lights heat a) b) h3()",
    "h1(h2(lights heat) a b) h3()",
    "h1(h2(lights heat) b a) h3()",
    "h1(h2(lights heat) b) a h3()",
    "h1(h2(lights heat) b) h3(a)",
    "h1(h2(lights heat) b) h3() a",
  ]);
  const down = [drawn(tree), ...seen];
  seen.length = 0;
  go("up");
  expect(seen).toEqual(down.reverse().slice(1));
});

let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());
const ask = (call: string, given: object) => flows.browser.call(`flow/engine:calls.${call}`, given as never) as Promise<string>;
const treeNow = async () => drawn((await flows.read("flow/engine:outputs.tree.value")) as FlowTree);

test("the user makes headings, and moves flows into them, which stays so when the engine is started again", async () => {
  await ask("create", { name: "Other" });
  const home = await ask("addHeading", { name: "Home" });
  const office = await ask("addHeading", { name: "Office", inside: home });
  await ask("create", { name: "Lights", inside: office });
  await ask("moveInTree", { item: "flow/other", inside: office, before: "flow/lights" });
  expect(await treeNow()).toBe("Home(Office(other lights))");
  await ask("renameHeading", { heading: office, name: "Study" });
  await flows.restartEngine();
  expect(await treeNow()).toBe("Home(Study(other lights))");
  await ask("removeHeading", { heading: home });
  await flows.browser.call("flow/other:calls.remove");
  expect(await treeNow()).toBe("Study(lights)");
});

test("what cannot be done to the tree is refused in words, and changes nothing", async () => {
  const home = await ask("addHeading", { name: "Home" });
  expect(await problemOf(ask("addHeading", { name: " " }))).toContain("must have a name");
  expect(await problemOf(ask("create", { name: "Lights", inside: "h7" }))).toContain('no heading "h7"');
  expect(await problemOf(ask("moveInTree", { item: home, inside: home }))).toContain("cannot be moved there");
  expect(await problemOf(ask("removeHeading", { heading: "h7" }))).toContain('no heading "h7"');
  expect(await problemOf(ask("renameHeading", { heading: "h7", name: "x" }))).toContain('no heading "h7"');
  expect(await treeNow()).toBe("Home()");
  expect(Object.keys(await flows.browser.get({ type: "flow.flow@1" }))).toEqual([]);
});
