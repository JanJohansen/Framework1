import { expect, test } from "bun:test";
import { accessOf, accessOfClient, allows, hidesObjects, levelOfCall, readAccessRules, type AccessRules } from "../src/index.ts";

const rules = (given: Partial<AccessRules> = {}): AccessRules => ({ baseLevel: "use", typeRules: [], tagRules: [], objectRules: [], followsLinks: false, ...given });
const lamp = { id: "hue/lamp", type: ["lamp@1", "hue.lamp@2"], tags: { room: ["Hall"] }, userTags: { Protected: ["yes"] } };

test("the object decides first, then the lowest of its types and tags, and then the base level", () => {
  expect(accessOf(rules(), lamp)).toEqual({ level: "use", reason: "base" });
  const byType = { type: "lamp", level: "administer" } as const;
  const byTag = { tag: "protected", level: "read" } as const;
  const byObject = { object: "hue/lamp", level: "change" } as const;
  expect(accessOf(rules({ typeRules: [byType] }), lamp)).toEqual({ level: "administer", reason: byType });
  expect(accessOf(rules({ typeRules: [byType], tagRules: [byTag] }), lamp)).toEqual({ level: "read", reason: byTag });
  expect(accessOf(rules({ typeRules: [byType], tagRules: [byTag], objectRules: [byObject] }), lamp)).toEqual({ level: "change", reason: byObject });
});

test("a rule for a type holds for all its versions, and only for that type", () => {
  expect(accessOf(rules({ typeRules: [{ type: "lamp@7", level: "none" }] }), lamp).level).toBe("none");
  expect(accessOf(rules({ typeRules: [{ type: "hue", level: "none" }] }), lamp).level).toBe("use");
});

test("a rule for a tag can have a value, and the lowest counts", () => {
  const inRoom = (value: string) => accessOf(rules({ baseLevel: "read", tagRules: [{ tag: "room", value, level: "use" }] }), lamp).level;
  expect(inRoom("Hall")).toBe("use");
  expect(inRoom("Attic")).toBe("read");
  expect(accessOf(rules({ tagRules: [{ tag: "room", level: "change" }, { tag: "room", value: "Hall", level: "read" }] }), lamp).level).toBe("read");
  expect(accessOf(rules({ tagRules: [{ tag: "room", value: "Hall", level: "read" }, { tag: "room", value: "Hall", level: "change" }] }), lamp).level).toBe("read");
});

test("an owner may do everything with its own objects, and what every client needs can be read", () => {
  const nothing = { name: "tablet", role: "role/nothing", rules: rules({ baseLevel: "none" }) };
  const levelOf = (id: string) => accessOfClient(nothing, { id, type: ["a@1"] }).level;
  expect(levelOf("hue/lamp")).toBe("none");
  expect(levelOf("tablet/screen")).toBe("administer");
  for (const id of ["client/tablet", "role/nothing", "f1/app", "type/lamp@1", "value-type/hue.colour@1"]) expect(levelOf(id)).toBe("read");
  expect(levelOf("client/other")).toBe("none");
  expect(accessOfClient({ ...nothing, role: "role/administrator" }, lamp).level).toBe("administer");
});

test("what a call needs, and the order of the levels", () => {
  expect(levelOfCall(undefined)).toBe("use");
  expect(levelOfCall({})).toBe("use");
  expect(levelOfCall({ forAdministrators: true })).toBe("administer");
  expect(levelOfCall({ accessLevel: "change" })).toBe("change");
  expect(allows("change", "use")).toBe(true);
  expect(allows("read", "use")).toBe(false);
});

test("rules that cannot be read do not open anything", () => {
  expect(readAccessRules({})).toEqual(rules({ baseLevel: "read" }));
  const read = readAccessRules({ baseLevel: { value: "owner" }, typeRules: { value: [{ type: "lamp", level: "all" }, 3] }, tagRules: { value: "no" } });
  expect(read).toEqual(rules({ baseLevel: "read", typeRules: [{ type: "lamp", level: "none" }] }));
  expect([hidesObjects(read), hidesObjects(rules())]).toEqual([true, false]);
});
