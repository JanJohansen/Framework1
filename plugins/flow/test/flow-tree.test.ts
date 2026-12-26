import { afterEach, beforeEach, expect, test } from "bun:test";
import { flowTree, type FlowTree } from "../src/types/flow-tree.ts";
import { problemOf, startFlows, type RunningFlows } from "./running-flows.ts";

// How the flows are organised in a tree of folders. The tree itself is tested in the SDK.

/** A tree in short form, such as `a home(office(lights heat) b)`. */
const drawn = (tree: FlowTree): string => tree.map((item) => (flowTree.isFolder(item) ? `${item.name}(${drawn(item.items)})` : item.flow.replace("flow/", ""))).join(" ");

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
