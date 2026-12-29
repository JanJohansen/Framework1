import { afterEach, beforeEach, expect, test } from "bun:test";
import { agentTools, defineType, type AgentAnswer, type AgentTool, type Client, type LiveObject } from "@f1/sdk";
import { light, switchable } from "@f1/test-hub/types";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startBoards } from "../src/plugin-server/boards.ts";
import { startForAgents } from "../src/plugin-server/for-agents.ts";
import type { Layout } from "../src/types/layout.ts";

// The tools that the plugin gives AI agents.
const meter = defineType({ name: "home.meter@1", outputs: { power: { portType: "state", valueType: { type: "number@1", unit: "W" }, name: "Power" } } });

let hub: TestHub;
let agent: Client;
beforeEach(async () => {
  hub = await startTestHub({ approveAll: false, plugins: ["dashboard", "home"], pluginSecret: "made-up" });
  const home = await hub.connect("home", { secret: "made-up" });
  home.announce("lamp", { type: [light, switchable], name: "Lamp", outputs: { on: { value: true } }, onInput: { on() {} } });
  home.announce("meter", { name: "Meter", type: [meter], outputs: { power: { value: 3 } } });
  await home.get("home/lamp");
  const plugin = await hub.connect("dashboard", { secret: "made-up" });
  startForAgents(plugin, await startBoards(plugin));
  agent = await hub.connect("agent-claude", { secret: "another", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
});
afterEach(() => hub.stop());

/** Uses the tool in the way that the plugin for agents does. */
async function use(name: string, given: object = {}): Promise<AgentAnswer> {
  const [id] = Object.keys(await agent.get({ type: agentTools.name }));
  const { call } = (((await agent.get(id!)) as LiveObject).outputs.tools!.value as AgentTool[]).find((tool) => tool.name === name)!;
  return (await agent.call(`${id}:calls.${call}`, given as never)) as AgentAnswer;
}
const problemOf = (asked: Promise<unknown>) => asked.then(() => "nothing", (error: Error) => error.message);
const layoutOf = async (id: string) => ((await agent.get(id)) as LiveObject).outputs.layout!.value as Layout;
const lampCard = { type: "object", object: "home/lamp", x: 0, y: 4, width: 12, height: 12 };
const heading = { type: "heading", text: "Kitchen", x: 0, y: 0, width: 32, height: 4 };

test("every example in the guide can be saved, apart from what is made up in it", async () => {
  const { text } = await use("read_dashboard_guide");
  const examples = [...text.matchAll(/^\{.*\}$/gm)].map(([line]) => JSON.parse(line) as { type: string });
  expect(new Set(examples.map(({ type }) => type))).toEqual(new Set(["object", "value", "heading", "page-link", "group"]));
  const known = JSON.parse(JSON.stringify(examples).replaceAll("home-assistant/device/ceiling", "home/lamp").replaceAll("home-assistant/device/meter", "home/meter").replaceAll("dashboard/board-3", "dashboard/board-1"));
  await use("save_dashboard", { name: "First", screen: "tablet", cards: [] });
  const { text: answer } = await use("save_dashboard", { name: "Examples", screen: "tablet", format: "16:10", cards: known });
  expect(answer).not.toContain("Left out");
});

test("a dashboard is made, read and changed, and its cards keep their keys", async () => {
  const made = await use("save_dashboard", { name: "Kitchen", screen: "tablet", cards: [heading, lampCard] });
  expect(made.changed).toEqual({ name: "Kitchen", link: "#/dashboard/board-1" });
  expect(made.text).toContain("dashboard/board-1");
  expect(await layoutOf("dashboard/board-1")).toMatchObject({ screen: "tablet", format: "16:10", columns: 32, cards: [{ key: "c1", text: "Kitchen" }, { key: "c2", object: "home/lamp" }] });
  const { text } = await use("read_dashboard", { id: "dashboard/board-1" });
  expect(text).toContain("Kitchen (dashboard/board-1), version 1");
  expect(text).toContain("32 columns");
  const cards = [...text.matchAll(/^\{.*\}$/gm)].map(([line]) => JSON.parse(line));
  expect(cards).toEqual((await layoutOf("dashboard/board-1")).cards as never);
  await use("save_dashboard", { id: "dashboard/board-1", basedOn: 1, cards: [cards[1], { type: "value", object: "home/meter", output: "power", x: 12, y: 4, width: 8, height: 8 }] });
  expect((await layoutOf("dashboard/board-1")).cards).toMatchObject([{ key: "c2" }, { key: "c1", output: "power" }]);
});

test("all that is wrong is said at once, and nothing is saved", async () => {
  const problem = await problemOf(
    use("save_dashboard", {
      name: "Kitchen",
      screen: "tablet",
      cards: [
        { ...lampCard, object: "home/nothing" },
        { ...lampCard, y: 20, ports: ["on", "shine"] },
        { type: "value", object: "home/meter", output: "energy", x: 30, y: 40, width: 8, height: 8 },
        { type: "value", object: "home/meter", output: "energy", x: 0, y: 40, width: 8, height: 8 },
        { ...lampCard, y: 25 },
        { type: "page-link", to: "#/dashboard/board-9", x: 20, y: 0, width: 8, height: 4 },
        { type: "camera", x: 0, y: 60, width: 8, height: 8 },
      ],
    }),
  );
  for (const part of ['"home/nothing" does not exist', '"shine"', "outside the grid", 'no output "energy", but power', '"c2" and "c5" overlap', '"dashboard/board-9" does not exist', "a type that does not exist"]) expect(problem).toContain(part);
  expect(Object.keys(await agent.get({ type: "dashboard.board@1" }))).toEqual([]);
});

test("one that has been changed meanwhile, or that does not exist, is not overwritten", async () => {
  await use("save_dashboard", { name: "Kitchen", screen: "tablet", cards: [heading] });
  await agent.call("dashboard/board-1:calls.save", { layout: { ...(await layoutOf("dashboard/board-1")), cards: [] } } as never);
  expect(await problemOf(use("save_dashboard", { id: "dashboard/board-1", basedOn: 1, cards: [heading] }))).toContain("now version 2");
  expect(await problemOf(use("save_dashboard", { id: "dashboard/board-1", cards: [heading] }))).toContain("basedOn");
  expect(await problemOf(use("save_dashboard", { id: "dashboard/board-7", basedOn: 1, cards: [heading] }))).toContain("no dashboard");
  expect(await problemOf(use("save_dashboard", { cards: [heading] }))).toContain("name");
  expect((await layoutOf("dashboard/board-1")).cards).toEqual([]);
});

test("what a card cannot have is left out, and the agent is told", async () => {
  const { text } = await use("save_dashboard", { name: "Kitchen", screen: "tablet", cards: [{ ...lampCard, color: "red" }] });
  expect(text).toContain("Left out");
  expect(text).toContain("color");
});
