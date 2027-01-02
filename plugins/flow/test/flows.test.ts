import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { OutgoingStream } from "@f1/sdk";
import type { FlowGraph } from "../src/types/flow-graph.ts";
import { withPresentBlocks } from "../src/types/earlier-blocks.ts";
import { linked, block, probe, problemOf, startFlows, theLamp, theSwitch, type RunningFlows } from "./running-flows.ts";

// How flows are made, saved, deployed and removed.
let flows: RunningFlows;
beforeEach(async () => {
  flows = await startFlows();
});
afterEach(() => flows.stop());

const create = (name: string) => flows.browser.call("flow/engine:calls.create", { name }) as Promise<string>;
const save = (flow: string, flowGraph: unknown, basedOn?: number) => flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph, ...(basedOn !== undefined && { basedOn }) });
const deploy = (flow: string) => flows.browser.call(`${flow}:calls.deploy`);
/** What the engine and the flows have announced, without what is always there for agents. */
const flowObjects = async () => Object.keys(await flows.browser.get({ owner: "flow" })).filter((id) => !id.endsWith(`/${probe}`) && !["flow/mcp-tools", "flow/engine/stopped-flows"].includes(id)).sort();

test("a new flow has an ID from its name, and does nothing", async () => {
  expect(await create("Evening lights!")).toBe("flow/evening-lights");
  expect(await create("Evening Lights")).toBe("flow/evening-lights-2");
  expect(await create("Natlys på gården")).toBe("flow/natlys-paa-gaarden");
  expect(await create("夜")).toBe("flow/flow");
  expect(await flows.object("flow/evening-lights")).toMatchObject({ name: "Evening lights!", type: ["flow.flow@1"], persist: true, outputs: { running: { value: false } } });
  expect(await problemOf(create("  "))).toContain("must have a name");
});

test("a draft changes nothing until it is deployed, and is then gone", async () => {
  const flow = await create("Test");
  expect(await save(flow, { nodes: [theSwitch, theLamp], links: linked("source.on > lamp.on") })).toBe(1);
  flows.home.switch.patch({ outputs: { on: { value: true } } });
  await flows.settled();
  expect(flows.asked).toEqual([]);
  expect(await flowObjects()).toEqual(["flow/engine", "flow/test"]);
  await deploy(flow);
  await flows.untilIs(`${flow}:outputs.running.value`, true);
  await flows.settled();
  expect(flows.asked).toEqual([{ on: true }]);
  const { outputs } = await flows.object(flow);
  expect(outputs.draft).toBeUndefined();
  expect(outputs.deployed!.value).toMatchObject({ links: [{ id: "l1" }] });
  expect(await flows.object(`${flow}/l1`)).toMatchObject({ name: "Switch → Lamp", from: "home/switch:outputs.on", tags: { flow: [flow] } });
});

test("a flow that no longer hides the ports without a link shows them also when it has been deployed", async () => {
  const flow = await create("Test");
  const flowGraphOf = async (which: "draft" | "deployed") => (await flows.object(flow)).outputs[which]?.value;
  const shown = { nodes: [theSwitch], links: [] };
  await save(flow, { ...shown, hidesUnlinked: true });
  await deploy(flow);
  expect(await flowGraphOf("deployed")).toMatchObject({ hidesUnlinked: true });
  await save(flow, { ...shown, hidesUnlinked: true });
  await save(flow, shown);
  expect(await flowGraphOf("draft")).not.toHaveProperty("hidesUnlinked");
  await deploy(flow);
  expect(await flowGraphOf("deployed")).not.toHaveProperty("hidesUnlinked");
});

test("a draft can be discarded, and one that is based on an old version is refused", async () => {
  const flow = await create("Test");
  expect(await save(flow, { nodes: [theSwitch], links: [] }, 0)).toBe(1);
  expect(await save(flow, { nodes: [theLamp], links: [] }, 1)).toBe(2);
  expect(await problemOf(save(flow, { nodes: [], links: [] }, 1))).toContain("another window");
  await flows.browser.call(`${flow}:calls.discardDraft`);
  expect((await flows.object(flow)).outputs).toMatchObject({ draftVersion: { value: 3 } });
  expect((await flows.object(flow)).outputs.draft).toBeUndefined();
  expect(await problemOf(save(flow, { nodes: [], links: [] }, 2))).toContain("another window");
});

test("a flow graph that cannot run is refused in words, and what runs goes on", async () => {
  const flow = await flows.runFlow([theSwitch, theLamp], linked("source.on > lamp.on"));
  const tryFlowGraph = async (nodes: unknown[], links: unknown[] = []) => {
    await save(flow, { nodes, links });
    return deploy(flow).then(
      () => "deployed",
      (error: Error) => error.message,
    );
  };
  expect(await tryFlowGraph([block("n1", "teapot")])).toContain('no type of block with the name "flow.teapot@1"');
  expect(await tryFlowGraph([block("n1", "delay", { onAfter: -1 })])).toContain("“Delay”: Wait before it becomes true: -1 is below");
  expect(await tryFlowGraph([theSwitch], linked("source.on > lamp.on"))).toContain("a node that is not there");
  expect(await tryFlowGraph([block("n1", "script", { outputs: [{ name: "a b", valueType: "number@1" }] })])).toContain('"a b" cannot be the name of a port');
  expect(await problemOf(save(flow, { nodes: [{ id: "n1" }], links: [] }))).toContain("no place");
  expect(await problemOf(save(flow, { nodes: [theLamp, theLamp], links: [] }))).toContain('two nodes or links with the ID "lamp"');
  flows.home.switch.patch({ outputs: { on: { value: true } } });
  await flows.settled();
  expect(flows.asked).toEqual([{ on: true }]);
});

test("deploying removes and makes what differs, and leaves the rest alone", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "toggle"), block("n2", "toggle"), theLamp], linked("source.pressed > n1.toggle()", "n1.on > lamp.on"));
  await flows.untilIs("home/lamp:outputs.on.value", false);
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
  await flows.browser.patch("home/lamp", { inputs: { on: { value: false } } });
  flows.asked.length = 0;
  await flows.redraw(flow, [theSwitch, block("n1", "toggle"), block("n3", "delay"), theLamp], linked("source.pressed > n1.toggle()", "n1.on > lamp.on", "n1.on > n3.on"));
  expect(await flowObjects()).toEqual(["flow/engine", flow, `${flow}/l1`, `${flow}/l2`, `${flow}/l3`, `${flow}/n1`, `${flow}/n3`]);
  // The toggle is still on, and the lamp that was turned off by hand is not turned on again.
  expect(await flows.read(`${flow}/n1:outputs.on.value`)).toBe(true);
  expect(flows.asked).toEqual([]);
  await flows.untilIs(`${flow}/n3:outputs.on.value`, true);
});

test("moving a node on the flow graph starts nothing again", async () => {
  const startedCode = "function setup() { outputs.started.value = Math.random(); }";
  const flow = await flows.runFlow([block("n1", "script", { outputs: [{ name: "started", valueType: "number@1" }], code: startedCode })]);
  const readStarted = () => flows.read(`${flow}/n1:outputs.started.value`);
  while ((await readStarted()) === undefined) await Bun.sleep(1);
  const started = await readStarted();
  await flows.redraw(flow, [{ ...block("n1", "script", { code: startedCode, outputs: [{ name: "started", valueType: "number@1" }] }), x: 500 }]);
  expect(await readStarted()).toBe(started);
  expect(((await flows.read(`${flow}:outputs.deployed.value.nodes`)) as { x: number }[])[0]).toMatchObject({ x: 500 });
  await flows.browser.call(`${flow}:calls.restart`);
  while ((await readStarted()) === started) await Bun.sleep(1);
});

test("a flow can be renamed and removed, with all that it has made", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "toggle")], linked("source.on > n1.on"));
  await flows.browser.call(`${flow}:calls.rename`, { name: "Another" });
  expect((await flows.object(flow)).name).toBe("Another");
  await flows.browser.call(`${flow}:calls.remove`);
  await flows.settled();
  expect(await flowObjects()).toEqual(["flow/engine"]);
});

test("only an administrator can do anything to a flow", async () => {
  const flow = await flows.runFlow([theSwitch]);
  const guest = await flows.hub.connect("guest", { secret: "third", onWaiting: () => void flows.browser.call("client/guest:calls.approve") });
  expect(await problemOf(guest.call("flow/engine:calls.create", { name: "Mine" }))).toContain("needs the access level Change");
  for (const call of ["deploy", "discardDraft", "restart", "remove", "setDisabled"]) expect(await problemOf(guest.call(`${flow}:calls.${call}`, call === "setDisabled" ? { value: true } : undefined))).toContain("needs the access level Change");
  expect(await problemOf(guest.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: [], links: [] } }))).toContain("needs the access level Change");
  expect(await guest.get(flow)).toMatchObject({ name: "Test" });
});

test("a disabled flow does nothing, also not between two devices, and goes on where it was when it is enabled", async () => {
  const nodes = [theSwitch, block("n1", "toggle"), theLamp];
  const flow = await flows.runFlow(nodes, linked("source.on > lamp.on", "source.pressed > n1.toggle()", "source.chosen > lamp.effect", "source.pressed > lamp.blink()"));
  await flows.browser.call(`${flow}/n1:calls.turnOn`);
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  const setDisabled = (value: boolean) => flows.browser.call(`${flow}:calls.setDisabled`, { value });
  await setDisabled(true);
  expect((await flows.object(flow)).outputs).toMatchObject({ disabled: { value: true }, running: { value: false }, error: { value: [] } });
  expect(await problemOf(flows.browser.call(`${flow}/n1:calls.toggle`))).toContain('has no call "toggle" right now');
  expect(await problemOf(flows.browser.call(`${flow}:calls.restart`))).toContain("disabled");
  const nothingHappens = async () => {
    flows.home.switch.emit("pressed");
    flows.home.switch.patch({ outputs: { on: { value: true } } });
    await flows.settled();
    expect(flows.asked).toEqual([]);
  };
  await nothingHappens();
  // It stays disabled, also when it is changed.
  await flows.restartEngine();
  expect((await flows.object(flow)).outputs).toMatchObject({ disabled: { value: true }, running: { value: false } });
  await save(flow, { nodes: [...nodes, block("n2", "toggle")], links: linked("source.on > lamp.on", "source.pressed > n2.toggle()") });
  await deploy(flow);
  expect((await flows.object(flow)).outputs.draft).toBeUndefined();
  await nothingHappens();
  await setDisabled(false);
  await flows.untilIs(`${flow}:outputs.running.value`, true);
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  await flows.settled();
  expect(flows.asked).toEqual([{ on: true }]);
  flows.home.switch.emit("pressed");
  await flows.untilIs(`${flow}/n2:outputs.on.value`, true);
});

test("after the engine has been started again, everything runs as before", async () => {
  const flow = await flows.runFlow([theSwitch, block("n1", "toggle"), theLamp], linked("source.pressed > n1.toggle()", "n1.on > lamp.on"));
  await save(flow, { nodes: [theSwitch], links: [] });
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", true);
  flows.asked.length = 0;
  await flows.restartEngine();
  await flows.settled();
  expect(await flows.object(flow)).toMatchObject({ online: true, outputs: { running: { value: true }, draft: { value: { links: [] } }, draftVersion: { value: 2 } } });
  expect(flows.asked).toEqual([]);
  flows.home.switch.emit("pressed");
  await flows.untilIs("home/lamp:outputs.on.value", false);
  expect(flows.asked).toEqual([{ on: false }]);
});

test("after F1 has been started again, everything runs as before, and only what has changed is given", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-flows-`);
  try {
    await flows.stop();
    flows = await startFlows({ file: `${folder}/framework1.sqlite` });
    const nodes = [theSwitch, block("n1", "toggle"), block("n2", "compare", { with: 10 }), theLamp];
    const flow = await flows.runFlow(nodes, linked("source.pressed > n1.toggle()", "n1.on > lamp.on", "source.level > n2.value", "n2.becameTrue > lamp.blink()"));
    flows.home.switch.emit("pressed");
    flows.home.switch.patch({ outputs: { level: { value: 5 } } });
    await flows.untilIs(`${flow}/n2:outputs.result.value`, false);
    await flows.untilIs("home/lamp:outputs.on.value", true);
    flows.asked.length = 0;
    await flows.restartAll({ level: { value: 20 } });
    await flows.untilIs(`${flow}/n2:outputs.result.value`, true);
    await flows.settled();
    expect(await flows.read(`${flow}/n1:outputs.on.value`)).toBe(true);
    expect(flows.asked).toEqual(["blink"]);
  } finally {
    await flows.stop();
    await rm(folder, { recursive: true, force: true, maxRetries: 5 });
    flows = await startFlows();
  }
});

test("a flow with the earlier button, whose output was an event, has the present one and does the same", async () => {
  const flow = await flows.runFlow([block("n1", "button@2"), theLamp], linked("n1.clicked > lamp.blink()"));
  const flowGraph = (await flows.read(`${flow}:outputs.deployed.value`)) as FlowGraph;
  const earlier = {
    ...flowGraph,
    nodes: flowGraph.nodes.map((node) => (node.id === "n1" ? { ...node, type: "flow.button@1", hidden: ["outputs.pressed"] } : node)),
    links: [{ ...flowGraph.links[0]!, from: { node: "n1", port: "outputs.pressed" } }],
  };
  await flows.restartEngine(async () => {
    const before = await flows.hub.connect("flow", { secret: "made-up" });
    await before.patch(flow, { outputs: { deployed: { value: earlier } } });
    await before.patch(`${flow}/n1`, { type: ["flow.button@1"], outputs: { clicked: null, pressed: null } });
    before.close();
  });
  await flows.untilIs(`${flow}:outputs.running.value`, true);
  const present = flowGraph.nodes.map((node) => (node.id === "n1" ? { ...node, hidden: ["outputs.clicked"] } : node));
  expect(await flows.read(`${flow}:outputs.deployed.value`)).toEqual({ ...flowGraph, nodes: present });
  await flows.settled();
  expect(flows.asked).toEqual([]);
  await flows.browser.call(`${flow}/n1:calls.press`);
  await flows.settled();
  expect(flows.asked).toEqual(["blink"]);
});

test("a flow with a link to the earlier input of a browser has one to its announcements, in what runs and in the draft, and moves it once", async () => {
  const wall = await flows.hub.connect("wall", { secret: "another", onWaiting: async (_, enter) => enter(await flows.hub.createAdministratorCode()) });
  const pieces: string[] = [];
  const stream = { portType: "stream", valueType: "audio@1" } as const;
  wall.announce("sound", {
    type: ["audio.browser@1"],
    definition: { inputs: { announcement: { ...stream, severalSenders: true } } },
    onStreamInput: { announcement: (incoming) => incoming.onPiece(({ data }) => void pieces.push(new TextDecoder().decode(data))) },
  });
  const sources: OutgoingStream[] = [];
  flows.home.client.announce("voice", { type: ["made-up.voice@1"], definition: { outputs: { audio: { portType: "stream", valueType: { type: "audio@1", formats: [{ audio: "made-up" }] } } } }, onStreamOutput: { audio: (outgoing) => void sources.push(outgoing) } });
  const nodes = [{ id: "voice", object: "home/voice", x: 0, y: 0 }, { id: "wall", object: "wall/sound", x: 300, y: 0 }];
  const flow = await flows.runFlow(nodes, linked("voice.audio > wall.announcement"));
  const flowGraph = (await flows.read(`${flow}:outputs.deployed.value`)) as FlowGraph;
  const [link] = flowGraph.links;
  const earlier = {
    ...flowGraph,
    nodes: flowGraph.nodes.map((node) => (node.id === "wall" ? { ...node, shown: ["inputs.speaker"], hidden: ["outputs.isTalking"] } : node)),
    links: [{ ...link!, to: { node: "wall", port: "inputs.speaker" } }],
  };
  await flows.restartEngine(async () => {
    const before = await flows.hub.connect("flow", { secret: "made-up" });
    await before.patch(flow, { outputs: { deployed: { value: earlier }, draft: { value: earlier } } });
    // The link itself is saved too, and its ends cannot be changed.
    await before.patch(`${flow}/${link!.id}`, null);
    before.announce(`${flow.slice("flow/".length)}/${link!.id}`, { type: ["link@1"], from: "home/voice:outputs.audio", to: "wall/sound:inputs.speaker", persist: true, tags: { flow: [flow] } });
    await before.get(`${flow}/${link!.id}`);
    before.close();
  });
  await flows.untilIs(`${flow}:outputs.running.value`, true);
  const present = { ...flowGraph, nodes: flowGraph.nodes.map((node) => (node.id === "wall" ? { ...node, shown: ["inputs.announcement"], hidden: ["outputs.isTalking"] } : node)) };
  for (const which of ["deployed", "draft"]) expect(await flows.read(`${flow}:outputs.${which}.value`)).toEqual(present);
  expect((await flows.object(`${flow}/${link!.id}`)).to).toBe("wall/sound:inputs.announcement");
  await flows.untilIs(`${flow}/${link!.id}:outputs.error.value`, []);
  sources.at(-1)!.send(new TextEncoder().encode("Dinner"));
  while (pieces.length === 0) await Bun.sleep(1);
  expect(pieces).toEqual(["Dinner"]);
  expect(withPresentBlocks(present as FlowGraph)).toBe(present as FlowGraph);
});

test("a flow with the earlier block for all, any or none has And and Or instead, and an input that nothing is linked to does not count", async () => {
  const nodes = [theSwitch, block("all", "and", { count: 3 }), block("any", "or"), block("none", "or", { isOpposite: true })];
  const names = ["all", "any", "none"];
  const flow = await flows.runFlow(nodes, linked(...names.map((each) => `source.on > ${each}.b`), "all.result > any.a"));
  flows.home.switch.patch({ outputs: { on: { value: true } } });
  const results = () => Promise.all(names.map((each) => flows.read(`${flow}/${each}:outputs.result.value`)));
  await flows.untilIs(`${flow}/none:outputs.result.value`, false);
  await flows.settled();
  expect(await results()).toEqual([true, true, false]);
  const flowGraph = (await flows.read(`${flow}:outputs.deployed.value`)) as FlowGraph;
  // What an earlier version of the plugin has saved. All was what a new one had, so it was not always written.
  const earlier = {
    ...flowGraph,
    nodes: flowGraph.nodes.map((node) => (names.includes(node.id) ? { ...node, type: "flow.combine@1", settings: { all: { count: 3 }, any: { how: "any" }, none: { how: "none" } }[node.id] } : node)),
  };
  await flows.restartEngine(async () => {
    const before = await flows.hub.connect("flow", { secret: "made-up" });
    await before.patch(flow, { outputs: { deployed: { value: earlier }, draft: { value: earlier } } });
    for (const each of names) await before.patch(`${flow}/${each}`, { type: ["flow.combine@1"] });
    before.close();
  });
  await flows.untilIs(`${flow}:outputs.running.value`, true);
  await flows.settled();
  for (const which of ["deployed", "draft"]) expect(await flows.read(`${flow}:outputs.${which}.value`)).toEqual(flowGraph);
  expect((await flows.object(`${flow}/any`)).type).toEqual(["flow.or@1"]);
  // The links have nothing new to carry, so the inputs must have been kept.
  expect(await results()).toEqual([true, true, false]);
  flows.home.switch.patch({ outputs: { on: { value: false } } });
  await flows.untilIs(`${flow}/none:outputs.result.value`, true);
  await flows.untilIs(`${flow}/any:outputs.result.value`, false);
});

test("an input has its default value when the flow starts, and a link decides while there is one", async () => {
  const delayed = { ...block("n1", "delay", { offAfter: 0 }), values: { on: true } };
  const flow = await flows.runFlow([theSwitch, delayed]);
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  // What somebody sets meanwhile is gone when it starts again.
  await flows.browser.patch(`${flow}/n1`, { inputs: { on: { value: false } } });
  await flows.untilIs(`${flow}/n1:outputs.on.value`, false);
  await flows.restartEngine();
  await flows.untilIs(`${flow}/n1:outputs.on.value`, true);
  flows.home.switch.patch({ outputs: { level: { value: 7 } } });
  const compared = (more: object = {}) => ({ ...block("n2", "compare", { with: 5 }), ...more });
  await flows.redraw(flow, [theSwitch, compared({ values: { value: 3 } })]);
  await flows.untilIs(`${flow}/n2:outputs.result.value`, false);
  await flows.redraw(flow, [theSwitch, compared({ values: { value: 3 } })], linked("source.level > n2.value"));
  await flows.untilIs(`${flow}/n2:outputs.result.value`, true);
  await flows.redraw(flow, [theSwitch, compared({ values: { value: 3 } })]);
  await flows.untilIs(`${flow}/n2:outputs.result.value`, false);
  expect(await flows.read(`${flow}/n2:inputs.value.value`)).toBe(3);
});

test("a default value that is taken away leaves nothing behind, also when the flow is disabled meanwhile", async () => {
  const compared = (values?: object) => ({ ...block("n1", "compare"), ...(values && { values }) }) as never;
  const flow = await flows.runFlow([compared({ value: 3 })]);
  expect(await flows.read(`${flow}/n1:inputs.value.value`)).toBe(3);
  await flows.redraw(flow, [compared()]);
  expect(await flows.read(`${flow}/n1:inputs.value.value`)).toBeUndefined();
  await flows.redraw(flow, [compared({ value: 4 })]);
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: true });
  await flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: [compared()], links: [] } });
  await flows.browser.call(`${flow}:calls.deploy`);
  await flows.browser.call(`${flow}:calls.setDisabled`, { value: false });
  expect(await flows.read(`${flow}/n1:inputs.value.value`)).toBeUndefined();
});

test("a default value that does not fit its input is refused in words", async () => {
  const flow = (await flows.browser.call("flow/engine:calls.create", { name: "Test" })) as string;
  const tryValues = async (values: unknown) => {
    const flowGraph = { nodes: [{ ...block("n1", "compare"), values }], links: [] };
    return problemOf(flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph }).then(() => flows.browser.call(`${flow}:calls.deploy`)));
  };
  expect(await tryValues({ value: "warm" })).toBe('“Compare”: the default value of Value: "warm" is not a number');
  expect(await tryValues({ other: 1 })).toBe('“Compare”: there is a default value for "other", which is not an input');
  expect(await tryValues("warm")).toContain("default values");
});
