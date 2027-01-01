import { expect, test } from "bun:test";
import { overlaps } from "@f1/sdk/vue";
import { overviewOf, type OverviewLink, type OverviewObject } from "../src/ui/overview.ts";

const object = (id: string, type: string, values: Record<string, unknown> = {}, problems: string[] = []): OverviewObject => ({ id, name: id.slice(id.lastIndexOf("/") + 1), type, values, problems });
const kitchen = object("kitchen/sound", "audio.browser@1", { isTalking: false });
const phone = object("phone/sound", "audio.browser@1", { isTalking: false });
/** Hears nothing, since it was opened without HTTPS. */
const tablet = object("tablet/sound", "audio.browser@1");
const ask = (values = {}) => object("audio/push-to-talk/ask", "audio.global-push-to-talk@1", { device: "kitchen/sound", ...values });
const siren = (values = {}, problems: string[] = []) => object("audio/player/siren", "audio.player@1", values, problems);
const all = (values = {}) => object("audio/all-browsers", "audio.speaker-group@1", { _members: [{ id: "kitchen/sound", name: "Kitchen" }, { id: "phone/sound", name: "Phone" }], ...values });
const hears = object("speech/speech-to-text/hears", "speech.speech-to-text@1", { model: "parakeet-v3" });
const anna = (values = {}) => object("speech/text-to-speech/anna", "speech.text-to-speech@1", { model: "voxcpm", ...values });
const voxcpm = (state: string) => object("speech/voxcpm", "speech.model@1", { state });
const link = (id: string, from: string, to: string, more: Partial<OverviewLink> = {}): OverviewLink => ({ id: `flow/${id}`, from, to, flow: `flow/${id.split("/")[0]}`, ...more });
const others = new Map([["flow/alarms/told", { name: "Notifications", type: "flow.notifications@1" }], ["flow/alarms", { name: "Alarms", type: "flow.flow@1" }]]);
const draw = (objects: OverviewObject[], links: OverviewLink[] = []) => {
  const drawing = overviewOf({ objects, links, others });
  return { ...drawing, node: (id: string) => drawing.nodes.find((node) => node.id === id)!, line: (id: string) => drawing.lines.find((line) => line.id === id)!, region: (id: string) => drawing.regions.find((region) => region.id === id)! };
};
const alarms = [link("alarms/l1", "flow/alarms/told:outputs.alarmArrived", "audio/player/siren:calls.play"), link("alarms/l2", "audio/player/siren:outputs.audio", "audio/all-browsers:inputs.alarm")];

test("browsers are at the left and at the right, and the server is between them with a boundary for each plugin", () => {
  const drawing = draw([kitchen, phone, tablet, ask(), siren(), all(), hears, anna()], alarms);
  const { node, region } = drawing;
  expect(node("source:tablet/sound")).toBeUndefined();
  expect(node("destination:tablet/sound")).toBeDefined();
  const inOrder = ["source:kitchen/sound", "audio/player/siren", "speech/text-to-speech/anna", "audio/all-browsers", "destination:kitchen/sound"].map((id) => node(id).x);
  expect(inOrder).toEqual(inOrder.toSorted((first, second) => first - second));
  const isIn = (id: string, boundary: string) => {
    const [inside, outside] = [node(id), region(boundary)];
    return inside.x > outside.x && inside.y > outside.y && inside.x + inside.width < outside.x + outside.width && inside.y + inside.height < outside.y + outside.height;
  };
  expect(isIn("audio/player/siren", "audio-sources") && isIn("audio/all-browsers", "audio-groups") && isIn("speech/speech-to-text/hears", "speech")).toBe(true);
  expect(isIn("audio/player/siren", "server") && !isIn("destination:kitchen/sound", "server")).toBe(true);
  // Nothing covers anything else.
  for (const first of drawing.nodes) for (const second of drawing.nodes) if (first !== second) expect(overlaps(first, second)).toBe(false);
});

test("the links of all flows are lines, and what a router and a group send on their own is dotted", () => {
  const { lines, line, node } = draw([kitchen, phone, ask(), siren(), all()], [...alarms, link("other/l1", "hue/lamp:outputs.on", "hue/other:inputs.on")]);
  expect(lines.map(({ id, style }) => [id, style])).toEqual([
    ["flow/alarms/l2", "thick"],
    ["audio/push-to-talk/ask#microphone", "dotted"], ["audio/push-to-talk/ask#reply", "dotted"],
    ["audio/all-browsers#kitchen/sound", "dotted"], ["audio/all-browsers#phone/sound", "dotted"],
  ]);
  // Each end is a port that is drawn.
  for (const { from, to } of lines) for (const end of [from, to]) expect(node(end.node).ports.some(({ id }) => id === end.port)).toBe(true);
  expect(line("audio/push-to-talk/ask#reply").to).toEqual({ node: "destination:kitchen/sound", port: "inputs.announcement" });
});

test("what is not an audio object has no box, and the audio object has a row that says what its port is linked to", () => {
  const told = { ...alarms[0]!, carriedAt: 5 };
  const lamp = link("lamps/l3", "audio/player/siren:outputs.isPlaying", "hue/lamp:inputs.on", { flow: undefined, problem: "The object is offline" });
  const { node, nodes, regions, lines } = draw([siren(), all()], [told, alarms[1]!, lamp]);
  expect(nodes.map(({ object: id }) => id).filter(Boolean)).toEqual(["audio/player/siren", "audio/all-browsers"]);
  expect(regions.some(({ id }) => id === "flow" || id === "hue")).toBe(false);
  expect(lines.some(({ id }) => id === "flow/alarms/l1")).toBe(false);
  const { rows, y, height, ports } = node("audio/player/siren");
  expect(rows).toMatchObject([
    { id: "flow/alarms/l1", text: "Play: Notifications, in the flow Alarms", title: "flow/alarms/told:outputs.alarmArrived", opens: { plugin: "flow", path: "alarms:selected=l1" }, carriedAt: 5 },
    { id: "flow/lamps/l3", text: "Is playing: hue/lamp", opens: { plugin: "explorer", path: "hue/lamp" }, problem: "The object is offline" },
  ]);
  // Only what goes to another box has a port, which is below the rows.
  expect(ports.map(({ id }) => id)).toEqual(["outputs.audio"]);
  const places = [y, ...rows.map((row) => row.y), ports[0]!.y, y + height];
  expect(places).toEqual(places.toSorted((first, second) => first - second));
  // A browser is drawn on both sides, and the row is on the side where the port is used.
  const clicked = draw([kitchen], [link("alarms/l9", "flow/alarms/told:outputs.alarmArrived", "kitchen/sound:calls.stop")]);
  expect([clicked.node("source:kitchen/sound").rows, clicked.node("destination:kitchen/sound").rows].map(({ length }) => length)).toEqual([0, 1]);
});

test("a stream to something that is no audio object counts as linked, and is active while something is played", () => {
  const recorded = (values = {}) => draw([siren(values)], [link("tape/l1", "audio/player/siren:outputs.audio", "tape/deck:inputs.audio")]).node("audio/player/siren");
  expect(recorded()).toMatchObject({ notes: [], rows: [{ isActive: false }] });
  expect(recorded({ isPlaying: true }).rows[0]!.isActive).toBe(true);
});

test("a line is active while something is played through it, and not because it is there", () => {
  const isActive = (objects: OverviewObject[], id: string) => draw(objects, [...alarms, link("house/l1", "kitchen/sound:outputs.microphone", "speech/speech-to-text/hears:inputs.audio")]).line(id).isActive;
  expect(isActive([kitchen, siren(), all()], "flow/alarms/l2")).toBe(false);
  expect(isActive([kitchen, siren({ isPlaying: true }), all()], "flow/alarms/l2")).toBe(true);
  expect(isActive([kitchen, siren(), all({ isPlaying: true })], "audio/all-browsers#kitchen/sound")).toBe(true);
  const talking = { ...kitchen, values: { isTalking: true } };
  expect(isActive([talking, ask(), hears], "flow/house/l1")).toBe(true);
  // What is said to the router goes to nobody else.
  expect(isActive([talking, ask({ isActive: true }), hears], "flow/house/l1")).toBe(false);
  expect(isActive([talking, ask({ isActive: true }), hears], "audio/push-to-talk/ask#microphone")).toBe(true);
  expect(isActive([kitchen, ask({ isReplying: true })], "audio/push-to-talk/ask#reply")).toBe(true);
});

test("one sees what is not linked, what fails, and which members are offline", () => {
  const { node, line } = draw([kitchen, siren({}, ["ffmpeg is not installed"]), all(), anna()], [{ ...alarms[1]!, problem: "The object is offline" }]);
  expect(node("speech/text-to-speech/anna").notes).toEqual(["“Audio” is not linked"]);
  expect(node("audio/player/siren")).toMatchObject({ notes: [], problems: ["ffmpeg is not installed"] });
  expect(node("audio/all-browsers").notes).toEqual(["Offline: Phone"]);
  expect(line("flow/alarms/l2").problem).toBe("The object is offline");
  expect(draw([all()]).node("audio/all-browsers").notes[0]).toBe("Nothing is linked to it");
});

test("a type without instances says how to create one, and speech is left out without its plugin", () => {
  const { node, region } = draw([kitchen, all()]);
  expect(node("none:audio.player@1")).toMatchObject({ title: "No player. Create one under Players and files", opens: [{ plugin: "audio", path: "players" }] });
  expect(node("none:audio.player@1").object).toBeUndefined();
  expect(region("speech")).toBeUndefined();
  expect(draw([voxcpm("ready")]).node("none:speech.snippet@1").title).toContain("No snippet");
});

test("the models are in a process outside the server, with who uses them", () => {
  const { node, region } = draw([kitchen, hears, anna(), voxcpm("ready"), object("speech/omnivoice", "speech.model@1", { state: "not-installed" })]);
  expect(node("speech/voxcpm")).toMatchObject({ state: { text: "Loaded", isActive: true }, notes: ["Used by anna"], opens: [{ plugin: "speech", path: "models" }] });
  expect(node("speech/omnivoice")).toMatchObject({ state: { text: "Not installed", isActive: false }, notes: ["Not used by any instance"] });
  expect(region("models").y).toBeGreaterThan(region("server").y + region("server").height);
  expect(draw([voxcpm("elsewhere")]).region("models").title).toBe("Model process, on another computer");
});

test("a click leads to the flow, to one of several, or to the page where it is made", () => {
  const twice = [...alarms, link("night/l7", "audio/player/siren:outputs.audio", "audio/all-browsers:inputs.audio")];
  expect(draw([siren(), all()], alarms).node("audio/player/siren").opens).toEqual([{ title: "Alarms", plugin: "flow", path: "alarms:selected=l1" }]);
  expect(draw([siren(), all()], twice).node("audio/player/siren").opens.map(({ path }) => path)).toEqual(["alarms:selected=l1", "night:selected=l7"]);
  expect(draw([siren()]).node("audio/player/siren").opens).toEqual([{ title: "Players and files", plugin: "audio", path: "players" }]);
});
