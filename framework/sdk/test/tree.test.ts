import { expect, test } from "bun:test";
import { defineTree, keepTree, treeCalls, type Tree, type TreeItem } from "@f1/sdk";

// A tree of folders in which a user organises something, here flowers.

const { isFolder, foldersAround, findItem, moveItem, removeFolder, stepOf, withLeaves } = defineTree("flower");
type Flowers = Tree<"flower">;
/** A tree in short form, such as `a home(office(rose lily) b)`. */
const drawn = (tree: Flowers): string => tree.map((item) => (isFolder(item) ? `${item.name}(${drawn(item.items)})` : item.flower.replace("garden/", ""))).join(" ");
const folder = (folder: string, ...items: TreeItem<"flower">[]): TreeItem<"flower"> => ({ folder, name: folder, items });
const flower = (name: string): TreeItem<"flower"> => ({ flower: `garden/${name}` });
const tree: Flowers = [flower("a"), folder("h1", folder("h2", flower("rose"), flower("lily")), flower("b")), folder("h3")];

test("something is moved into a folder, before something else and out again, but never into itself", () => {
  expect(drawn(moveItem(tree, "garden/a", { inside: "h2", before: "garden/lily" })!)).toBe("h1(h2(rose a lily) b) h3()");
  expect(drawn(moveItem(tree, "h2", { before: "garden/a" })!)).toBe("h2(rose lily) a h1(b) h3()");
  expect(drawn(moveItem(tree, "h2", { inside: "h3" })!)).toBe("a h1(b) h3(h2(rose lily))");
  expect(moveItem(tree, "h1", { inside: "h2" })).toBeUndefined();
  expect(moveItem(tree, "h1", { inside: "h1" })).toBeUndefined();
  expect(moveItem(tree, "garden/a", { inside: "h9" })).toBeUndefined();
  expect(drawn(moveItem(tree, "garden/a", { before: "garden/a" })!)).toBe(drawn(tree));
});

test("a folder that is removed leaves what was in it where it was", () => {
  expect(drawn(removeFolder(tree, "h1")!)).toBe("a h2(rose lily) b h3()");
  expect(removeFolder(tree, "garden/a")).toBeUndefined();
});

test("what is gone is left out, and what is new comes last", () => {
  expect(drawn(withLeaves(tree, ["garden/lily", "garden/new", "garden/b"]))).toBe("h1(h2(lily) b) h3() new");
  expect(foldersAround(tree, "garden/lily")).toEqual(["h1", "h2"]);
  expect(findItem(tree, "garden/rose")).toEqual(flower("rose"));
});

test("step by step, an item goes through the whole tree and back", () => {
  const seen: string[] = [];
  let now: Flowers = tree;
  const go = (step: "up" | "down") => {
    for (let place = stepOf(now, "garden/a", step); place; place = stepOf(now, "garden/a", step)) seen.push(drawn((now = moveItem(now, "garden/a", place)!)));
  };
  go("down");
  expect(seen).toEqual([
    "h1(a h2(rose lily) b) h3()",
    "h1(h2(a rose lily) b) h3()",
    "h1(h2(rose a lily) b) h3()",
    "h1(h2(rose lily a) b) h3()",
    "h1(h2(rose lily) a b) h3()",
    "h1(h2(rose lily) b a) h3()",
    "h1(h2(rose lily) b) a h3()",
    "h1(h2(rose lily) b) h3(a)",
    "h1(h2(rose lily) b) h3() a",
  ]);
  const down = [drawn(tree), ...seen];
  seen.length = 0;
  go("up");
  expect(seen).toEqual(down.reverse().slice(1));
});

test("the owner of a tree answers the calls that change it, shows each change, and refuses in words what cannot be done", () => {
  const flowers = ["garden/rose"];
  let shown: Flowers = [];
  const kept = keepTree({ shape: defineTree("flower"), saved: [], leaves: () => flowers, show: (tree) => (shown = tree) });
  expect(drawn(shown)).toBe("rose");
  const home = kept.onCall.addFolder({ name: " Home " });
  const office = kept.onCall.addFolder({ name: "Office", inside: home });
  kept.onCall.moveInTree({ item: "garden/rose", inside: office });
  flowers.push("garden/lily");
  kept.insert({ flower: "garden/lily" }, home);
  expect(drawn(shown)).toBe("Home(Office(rose) lily)");
  kept.onCall.renameFolder({ folder: office, name: "Study" });
  flowers.shift();
  kept.refresh();
  expect(drawn(shown)).toBe("Home(Study() lily)");
  const before = shown;
  expect(() => kept.onCall.addFolder({ name: " " })).toThrow("must have a name");
  expect(() => kept.onCall.moveInTree({ item: home, inside: home })).toThrow("cannot be moved there");
  expect(() => kept.onCall.removeFolder({ folder: "h7" })).toThrow('no folder "h7"');
  expect(() => kept.requireFolder("h7")).toThrow('no folder "h7"');
  expect(shown).toBe(before);
  kept.onCall.removeFolder({ folder: home });
  expect(drawn(kept.read())).toBe("Study() lily");
});

test("the calls are for administrators when the owner says so", () => {
  expect(treeCalls({ forAdministrators: true }).addFolder.forAdministrators).toBe(true);
  expect(treeCalls().moveInTree.forAdministrators).toBe(false);
});
