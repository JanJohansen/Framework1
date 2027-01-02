import { expect, test } from "bun:test";
import type { TagRule } from "@f1/sdk";
import { readRoles, ruleFrom, subjectsOf, withoutRule, withRule, type RoleMatch } from "../src/ui/roles.ts";

const role = (key: string, name: string, outputs: Record<string, unknown> = {}): [string, RoleMatch] => [`role/${key}`, { id: `role/${key}`, type: ["role@1"], name, owner: "f1", online: true, outputs: Object.fromEntries(Object.entries(outputs).map(([output, value]) => [output, { value }])) }];

test("roles are in the order of their access, with those of an administrator last", () => {
  const roles = readRoles(Object.fromEntries([role("tablet", "A tablet", { baseLevel: "none", typeRules: [{ type: "lamp", level: "use" }] }), role("agent", "Agent", { isBuiltIn: true }), role("administrator", "Administrator", { baseLevel: "administer", isBuiltIn: true }), role("guest", "Guest", { baseLevel: "use", isBuiltIn: true, isEdited: true })]));
  expect(roles.map(({ key }) => key)).toEqual(["guest", "administrator", "agent", "tablet"]);
  expect(roles[0]).toMatchObject({ isBuiltIn: true, isEdited: true, canBeEdited: true });
  expect(roles[1]).toMatchObject({ canBeEdited: false });
  expect(roles[3]!.rules).toMatchObject({ baseLevel: "none", typeRules: [{ type: "lamp", level: "use" }], followsLinks: false });
});

test("there is one rule about each thing", () => {
  const rules = withRule<TagRule>([{ tag: "room", level: "read" }], { tag: "Room", value: "Attic", level: "use" });
  expect(rules).toEqual([{ tag: "room", level: "read" }, { tag: "Room", value: "Attic", level: "use" }]);
  expect(withRule(rules, { tag: "ROOM", level: "none" })).toEqual([{ tag: "ROOM", level: "none" }, rules[1]!]);
  expect(withoutRule<TagRule>(rules, { tag: "room", level: "none" })).toEqual([rules[1]!]);
});

test("what is written in the fields becomes a rule", () => {
  expect(ruleFrom("typeRules", { subject: " lamp@2 ", value: "" }, "use")).toEqual({ type: "lamp", level: "use" });
  expect(ruleFrom("tagRules", { subject: "room", value: " " }, "use")).toEqual({ tag: "room", level: "use" });
  expect(ruleFrom("tagRules", { subject: "room", value: "Attic" }, "none")).toEqual({ tag: "room", value: "Attic", level: "none" });
  expect(ruleFrom("objectRules", { subject: "hue/lamp", value: "" }, "read")).toEqual({ object: "hue/lamp", level: "read" });
  expect(ruleFrom("objectRules", { subject: " ", value: "" }, "read")).toBeUndefined();
});

test("rules can be made for the types, tags and objects that there are", () => {
  const { types, tags, objects } = subjectsOf([
    { id: "b/2", type: ["lamp@1", "lamp@2"], tags: { room: ["Hall"] }, userTags: { room: ["Attic"], seen: ["yes"] } },
    { id: "a/1", name: "One", type: ["door@1"], tags: { room: ["Hall"] } },
  ]);
  expect(types).toEqual(["door", "lamp"]);
  expect([...tags]).toEqual([["room", ["Attic", "Hall"]], ["seen", ["yes"]]]);
  expect(objects).toEqual([{ id: "a/1", name: "One" }, { id: "b/2" }]);
});
