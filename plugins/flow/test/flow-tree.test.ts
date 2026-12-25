import { afterEach, beforeEach, expect, test } from "bun:test";
import { foldersAround, isFolder, moveItem, removeFolder, stepOf, withFlows, type FlowTree, type TreeItem } from "../src/types/flow-tree.ts";
import { problemOf, startFlows, type RunningFlows } from "./running-flows.ts";

// How the flows are organised in a tree of folders.

/** A tree in short form, such as `a home(office(lights heat) b)`. */
const drawn = (tree: FlowTree): string => tree.map((item) => (isFolder(item) ? `${item.name}(${drawn(item.items)})` : item.flow.replace("flow/", ""))).join(" ");
const folder = (folder: string, ...items: TreeItem[]): TreeItem => ({ folder, name: folder, items });
const flow = (name: string): TreeItem => ({ flow: `flow/${name}` });
const tree: FlowTree = [flow("a"), folder("h1", folder("h2", flow("lights"), flow("heat")), flow("b")), folder("h3")];

test("something is moved into a folder, before something else and out again, but never into itself", () => {
  expect(drawn(moveItem(tree, "flow/a", { inside: "h2", before: "flow/heat" })!)).toBe("h1(h2(lights a heat) b) h3()");
  expect(drawn(moveItem(tree, "h2", { before: "flow/a" })!)).toBe("h2(lights heat) a h1(b) h3()");
  expect(drawn(moveItem(tree, "h2", { inside: "h3" })!)).toBe("a h1(b) h3(h2(lights heat))");
  expect(moveItem(tree, "h1", { inside: "h2" })).toBeUndefined();
  expect(moveItem(tree, "h1", { inside: "h1" })).toBeUndefined();
  expect(moveItem(tree, "flow/a", { inside: "h9" })).toBeUndefined();
  expect(drawn(moveItem(tree, "flow/a", { before: "flow/a" })!)).toBe(drawn(tree));
});

test("a folder that is removed leaves what was in it where it was", () => {
  expect(drawn(removeFolder(tree, "h1")!)).toBe("a h2(lights heat) b h3()");
  expect(removeFolder(tree, "flow/a")).toBeUndefined();
});

test("flows that are gone are left out, and new ones come last", () => {
  expect(drawn(withFlows(tree, ["flow/heat", "flow/new", "flow/b"]))).toBe("h1(h2(heat) b) h3() new");
  expect(foldersAround(tree, "flow/heat")).toEqual(["h1", "h2"]);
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

test("the user makes folders, and moves flows into them, which stays so when the engine is started again", async () => {
  await ask("create", { name: "Other" });
  const home = await ask("addFolder", { name: "Home" });
  const office = await ask("addFolder", { name: "Office", inside: home });
  await ask("create", { name: "Lights", inside: office });
  await ask("moveInTree", { item: "flow/other", inside: office, before: "flow/lights" });
  expect(await treeNow()).toBe("Home(Office(other lights))");
  await ask("renameFolder", { folder: office, name: "Study" });
  await flows.restartEngine();
  expect(await treeNow()).toBe("Home(Study(other lights))");
  await ask("removeFolder", { folder: home });
  await flows.browser.call("flow/other:calls.remove");
  expect(await treeNow()).toBe("Study(lights)");
});

test("a tree from when folders were called headings is kept, with the same keys", async () => {
  await ask("create", { name: "Lights" });
  await flows.restartEngine(async () => {
    const old = await flows.hub.connect("flow", { secret: "made-up" });
    const tree = [{ heading: "h1", name: "Home", items: [{ heading: "h2", name: "Office", items: [{ flow: "flow/lights" }] }] }];
    old.announce("engine", { type: ["flow.engine@1"], persist: true, definition: { outputs: { tree: { portType: "state", valueType: "json@1" } } }, outputs: { tree: { value: tree } } } as never);
    await old.get("nobody/nothing").catch(() => {});
    old.close();
  });
  expect(await treeNow()).toBe("Home(Office(lights))");
  await ask("renameFolder", { folder: "h2", name: "Study" });
  expect(await treeNow()).toBe("Home(Study(lights))");
});

test("what cannot be done to the tree is refused in words, and changes nothing", async () => {
  const home = await ask("addFolder", { name: "Home" });
  expect(await problemOf(ask("addFolder", { name: " " }))).toContain("must have a name");
  expect(await problemOf(ask("create", { name: "Lights", inside: "h7" }))).toContain('no folder "h7"');
  expect(await problemOf(ask("moveInTree", { item: home, inside: home }))).toContain("cannot be moved there");
  expect(await problemOf(ask("removeFolder", { folder: "h7" }))).toContain('no folder "h7"');
  expect(await problemOf(ask("renameFolder", { folder: "h7", name: "x" }))).toContain('no folder "h7"');
  expect(await treeNow()).toBe("Home()");
  expect(Object.keys(await flows.browser.get({ type: "flow.flow@1" }))).toEqual([]);
});
