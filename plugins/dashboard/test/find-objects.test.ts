import { expect, test } from "bun:test";
import type { ObjectSummary } from "@f1/sdk";
import { aboutObject, flowsIn, objectsOfFlow, roomsIn, roomsOf, sourcesIn } from "../src/ui/find-objects.ts";

// What the list of what can be added is filtered by.
const object = (id: string, more: Partial<ObjectSummary> = {}): ObjectSummary => ({ id, type: ["device@1"], owner: id.split("/")[0]!, online: true, ...more });
const all = [
  object("hue/lamp", { tags: { room: ["Kitchen"] } }),
  object("hue/plug", { tags: { room: ["Kitchen"] }, userTags: { room: ["Attic"] } }),
  object("hue/other"),
  object("flow/heating", { type: ["flow.flow@1"], name: "Heating" }),
  object("flow/heating/slider", { type: ["flow.slider@1"], tags: { flow: ["flow/heating"] } }),
  object("flow/heating/link", { type: ["link@1"], tags: { flow: ["flow/heating"], links: ["flow/heating/slider", "hue/lamp"] } }),
  object("flow/evening/link", { type: ["link@1"], tags: { flow: ["flow/evening"], links: ["hue/plug", "hue/other"] } }),
];

test("the room that a user has given counts instead of that of the plugin", () => {
  expect(all.slice(0, 3).map(roomsOf)).toEqual([["Kitchen"], ["Attic"], []]);
  expect(roomsIn(all)).toEqual(["Attic", "Kitchen"]);
});

test("a flow has its own blocks, and what they are linked to", () => {
  expect(flowsIn(all)).toEqual(["flow/evening", "flow/heating"]);
  expect([...objectsOfFlow(all, "flow/heating")].sort()).toEqual(["flow/heating/link", "flow/heating/slider", "hue/lamp"]);
  expect(objectsOfFlow(all, "flow/evening").has("hue/lamp")).toBe(false);
});

test("what can be added comes from plugins and other clients, which are called what the user calls them", () => {
  const known = [...all, object("plugin/hue", { type: ["plugin@1"], owner: "f1", name: "Hue lamps" }), object("client/wall", { type: ["client@1"], owner: "f1", name: "Tablet" }), object("wall/screen"), object("nameless/thing"), object("f1/backup")];
  const listed = known.filter(({ id }) => !/^(plugin|client)/.test(id));
  expect(sourcesIn(listed, known)).toEqual([{ value: "f1", name: "F1" }, { value: "flow", name: "flow" }, { value: "hue", name: "Hue lamps" }, { value: "nameless", name: "nameless" }, { value: "wall", name: "Tablet" }]);
});

test("an object says what it is and where it belongs, and what a flow has made is a flow node", () => {
  const known = [...all, object("plugin/hue", { type: ["plugin@1"], owner: "f1", name: "Hue lamps" })];
  expect(aboutObject("hue/lamp", known)).toEqual({ kind: "Object", text: "lamp, from Hue lamps, in Kitchen" });
  expect(aboutObject("flow/heating/slider", known)).toEqual({ kind: "Flow node", text: "slider, in the flow Heating" });
  expect(aboutObject("hue/gone", known)).toEqual({ kind: "Object", text: "hue/gone" });
});
