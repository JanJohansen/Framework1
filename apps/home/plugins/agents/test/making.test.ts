import { afterEach, beforeEach, expect, test } from "bun:test";
import { agentTools, defineType, type AgentAnswer, type Client, type LiveObject } from "@f1/sdk";
import { resultOf, runAgents, send, until, useTool, withKey, type RunningAgents } from "./running-agents.ts";

// The tools that plugins give the agents, and which level an agent needs for them.
let running: RunningAgents;
let key: string;
let garden: Client;
const planted: unknown[] = [];

const forAgents = defineType({
  name: "garden.for-agents@1",
  calls: {
    guide: { name: "How to plant", description: "Says how a plant is described", result: "json@1" },
    plant: {
      name: "Plant something",
      description: "Plants it",
      arguments: {
        plant: { valueType: { type: "string@1", maxLength: 10 }, description: "What it is" },
        depth: { valueType: { type: "number@1", min: 1, max: 5, unit: "cm" }, optional: true },
        season: { valueType: { type: "enum@1", choices: [{ value: "spring", name: "In spring" }, { value: "autumn" }] }, optional: true },
        beds: { valueType: { type: "list@1", items: "json@1" }, optional: true },
      },
      result: "json@1",
    },
    dig: { description: "Is not a tool" },
  },
});

function announceTools(owner: Client, guide = "Dig first") {
  owner.announce("for-agents", {
    type: [agentTools, forAgents],
    outputs: { tools: { value: [{ call: "guide", name: "read_garden_guide", level: "look" }, { call: "plant", name: "plant", level: "make" }] } },
    onCall: {
      guide: (): AgentAnswer => ({ text: guide }),
      plant(given): AgentAnswer {
        if (given.plant === "stone") throw new Error("A stone does not grow");
        planted.push(given);
        return { text: `Planted ${given.plant}`, changed: { name: given.plant, link: `#/garden/${given.plant}` } };
      },
      dig() {},
    },
  });
}

beforeEach(async () => {
  planted.length = 0;
  running = await runAgents();
  key = await running.add("Claude");
  garden = await running.connectPlugin("garden");
  announceTools(garden);
  await garden.get("nobody/nothing").catch(() => {});
});
afterEach(() => running.stop());

const use = (name: string, given: object = {}) => useTool(running.address(), key, name, given);
const listed = async () => (await resultOf(await send(running.address(), "tools/list", {}, withKey(key)))).tools as { name: string; title: string; description: string; inputSchema: any; annotations: any }[];
const names = async () => (await listed()).map(({ name }) => name).sort();
const looking = ["find_objects", "read_history", "read_objects"];
const agent = async () => (await running.administrator.get("agents/agent-claude")) as LiveObject;
const setLevel = async (level: string) => {
  await running.administrator.patch("agents/agent-claude", { config: { level } });
  await until(async () => (await names()).includes("plant") === (level === "make"));
};

test("the calls of a plugin are tools, described as they are, and answer with a text and an address on the page", async () => {
  expect(await names()).toEqual([...looking, "plant", "read_garden_guide"].sort());
  const plant = (await listed()).find(({ name }) => name === "plant")!;
  expect(plant).toMatchObject({ title: "Plant something", description: "Plants it", annotations: { readOnlyHint: false } });
  expect(plant.inputSchema).toMatchObject({
    type: "object",
    required: ["plant"],
    additionalProperties: false,
    properties: {
      plant: { type: "string", maxLength: 10, description: "What it is" },
      depth: { type: "number", minimum: 1, maximum: 5, description: "In cm" },
      season: { type: "string", enum: ["spring", "autumn"] },
      beds: { type: "array", items: { type: "object" } },
    },
  });
  expect(await use("read_garden_guide")).toBe("Dig first");
  const port = new URL(running.hub.url).port;
  expect(await use("plant", { plant: "rose", depth: 2 })).toBe(`Planted rose\nThe user can open it at http://127.0.0.1:${port}/#/garden/rose`);
  expect(planted).toEqual([{ plant: "rose", depth: 2 }]);
});

test("behind a proxy, the address on the page is the one with HTTPS, and that of an IP address is not", async () => {
  await running.stop();
  running = await runAgents({ names: ["f1.example.com"], hasProxy: true });
  key = await running.add("Claude");
  garden = await running.connectPlugin("garden");
  announceTools(garden);
  await until(async () => (await names()).includes("plant"));
  const answer = await resultOf(await send(running.address(), "tools/call", { name: "plant", arguments: { plant: "rose" } }, { ...withKey(key), host: "f1.example.com:4101" }));
  expect(answer.content[0].text).toBe("Planted rose\nThe user can open it at https://f1.example.com/#/garden/rose");
  expect(await use("plant", { plant: "rose" })).toContain("at http://127.0.0.1:");
});

test("an agent that has only looked also knows the whole address of a place in F1", async () => {
  await running.stop();
  running = await runAgents({ names: ["f1.example.com"], hasProxy: true });
  key = await running.add("Claude");
  garden = await running.connectPlugin("garden");
  announceTools(garden, "The rose is at #/garden/rose");
  await until(async () => (await names()).includes("plant"));
  const headers = { ...withKey(key), host: "f1.example.com:4101" };
  const { instructions } = await resultOf(await send(running.address(), "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } }, headers));
  expect(instructions).toContain("https://f1.example.com/#/explorer/");
  const guide = await resultOf(await send(running.address(), "tools/call", { name: "read_garden_guide", arguments: {} }, headers));
  expect(guide.content[0].text).toBe("The rose is at #/garden/rose\n\nFor the user, write https://f1.example.com/ in front of a place that begins with #/");
});

test("what cannot be done is said in words, and changes nothing", async () => {
  const problemOf = (given: object) => use("plant", given).then(() => "nothing", (error: Error) => error.message);
  expect(await problemOf({ plant: "stone" })).toBe("A stone does not grow");
  expect(await problemOf({ plant: "rose", depth: 9 })).toContain("depth");
  expect(await problemOf({})).toContain("plant");
  expect(planted).toEqual([]);
});

test("the tools of a plugin that stops are gone, and those of somebody who is no plugin never come", async () => {
  garden.close();
  await until(async () => !(await names()).includes("plant"));
  expect(await names()).toEqual(looking);
  announceTools(await running.connectApproved("stranger"));
  await Bun.sleep(50);
  expect(await names()).toEqual(looking);
});

test("an agent with the level Look only reads, also when it knows the name of a tool", async () => {
  await setLevel("look");
  expect(await names()).toEqual([...looking, "read_garden_guide"].sort());
  expect(await use("plant", { plant: "rose" }).then(() => "used", () => "refused")).toBe("refused");
  expect(planted).toEqual([]);
  await setLevel("make");
  expect(await use("plant", { plant: "rose" })).toContain("Planted rose");
});

test("the level is there after a restart, and only an administrator changes it", async () => {
  await setLevel("look");
  await running.restartPlugin();
  expect(await names()).not.toContain("plant");
  expect((await agent()).config).toMatchObject({ level: "look" });
  const visitor = await running.connectApproved("visitor");
  expect(await visitor.patch("agents/agent-claude", { config: { level: "make" } }).then(() => "changed", (error: Error) => error.message)).toContain("administrator");
});

test("what an agent has changed is kept, each thing once and the latest first", async () => {
  for (const plant of ["rose", "tulip", "rose"]) await use("plant", { plant });
  const changes = async () => ((await agent()).outputs.changes?.value ?? []) as { at: number; name: string; link: string }[];
  await until(async () => (await changes()).length === 2);
  await running.restartPlugin();
  expect((await changes()).map(({ name, link }) => `${name} ${link}`)).toEqual(["rose #/garden/rose", "tulip #/garden/tulip"]);
  expect(Date.now() - (await changes())[0]!.at).toBeLessThan(60_000);
});
