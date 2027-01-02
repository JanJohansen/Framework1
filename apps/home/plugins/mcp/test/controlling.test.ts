import { afterEach, beforeEach, expect, test } from "bun:test";
import { mcpTools, defineType, linkType, type McpAnswer, type Client, type LiveObject, type OwnedObject } from "@f1/sdk";
import { resultOf, runAgents, send, until, useTool, withKey, type RunningAgents } from "./running-mcp.ts";

// What an agent with the level Control does in a made-up home.
let running: RunningAgents;
let key: string;
let home: Client;
let asked: unknown[];
let lamp: OwnedObject;

const lampType = defineType({
  name: "acme.lamp@1",
  inputs: {
    on: { portType: "state", valueType: "boolean@1" },
    level: { portType: "state", valueType: { type: "number@1", max: 100, unit: "%" } },
    mode: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "calm" }, { value: "party" }] } },
  },
  outputs: { on: { portType: "state", valueType: "boolean@1" }, level: { portType: "state", valueType: { type: "number@1", unit: "%" } } },
  calls: {
    blink: { arguments: { times: { valueType: "number@1" } }, result: "string@1" },
    reset: { accessLevel: "change" },
    removeAll: {},
  },
});
const announce = (name: string, more: object = {}) =>
  home.announce(name, {
    type: [lampType],
    name: name.toUpperCase(),
    outputs: { on: { value: false }, level: { value: 10 } },
    onInput: {
      on(value: unknown) {
        asked.push([name, "on", value]);
        (name === "lamp" ? lamp : other).patch({ outputs: { on: { value } } });
      },
      // This one never answers.
      level: (value: unknown) => void asked.push([name, "level", value]),
      mode(value: unknown) {
        asked.push([name, "mode", value]);
        (name === "lamp" ? lamp : other).patch({ outputs: { level: { value: 99 } } });
      },
    },
    onCall: { blink: ({ times }: { times: number }) => (asked.push([name, "blink", times]), "Blinked"), reset: () => void asked.push([name, "reset"]), removeAll: () => void asked.push([name, "removeAll"]) },
    ...more,
  } as never) as unknown as OwnedObject;
let other: OwnedObject;

beforeEach(async () => {
  asked = [];
  running = await runAgents();
  key = await running.add("Claude");
  home = await running.connectApproved("acme");
  lamp = announce("lamp");
  other = announce("freezer");
  await home.get("nobody/nothing").catch(() => {});
});
afterEach(() => running.stop());

const use = (name: string, given: object = {}) => useTool(running.address(), key, name, given);
const refusal = (name: string, given: object) => use(name, given).then(() => "nothing", (error: Error) => error.message);
const names = async () => (await resultOf(await send(running.address(), "tools/list", {}, withKey(key)))).tools.map(({ name }: { name: string }) => name) as string[];
async function setLevel(level: string) {
  await running.administrator.patch("mcp/agent-claude", { config: { level } });
  await until(async () => (await names()).includes("set_input") === (level === "control" || level === "run"));
}
const link = (name: string, from: string, to: string) => home.announce(name, { type: [linkType], from, to } as never) as unknown as OwnedObject;

test("only the levels Control and Run have the tools that control devices", async () => {
  for (const [level, has] of [["make", false], ["control", true], ["run", true], ["look", false]] as const) {
    await setLevel(level);
    expect((await names()).includes("call")).toBe(has);
  }
  expect(await refusal("set_input", { id: "acme/lamp", input: "on", value: "true" })).not.toBe("nothing");
  expect(asked).toEqual([]);
});

test("an agent sets an input, and is told what changed", async () => {
  await setLevel("control");
  expect(await use("set_input", { id: "acme/lamp", input: "on", value: "true" })).toContain("- on = true, and was false");
  expect(await use("set_input", { id: "acme/lamp", input: "on", value: "true" })).toContain("already");
  // A text without quotes is a text.
  expect(await use("set_input", { id: "acme/lamp", input: "mode", value: "party" })).toContain("level = 99 %, and was 10 %");
  expect(asked).toEqual([["lamp", "on", true], ["lamp", "on", true], ["lamp", "mode", "party"]]);
});

test("a device that does not answer is not said to have done it", async () => {
  await setLevel("control");
  const text = await use("set_input", { id: "acme/lamp", input: "level", value: "50" });
  expect(text).toContain("Nothing has changed");
  expect(text).toContain("do not say that it is done");
});

test("what cannot be set is said in words", async () => {
  await setLevel("control");
  expect(await refusal("set_input", { id: "acme/lamp", input: "colour", value: "1" })).toContain("on, level, mode");
  expect(await refusal("set_input", { id: "acme/lamp", input: "level", value: "500" })).toContain("100");
  expect(await refusal("set_input", { id: "acme/nothing", input: "on", value: "true" })).toContain("acme/nothing");
  expect(await refusal("call", { id: "acme/lamp", call: "sing" })).toContain("blink");
  expect(asked).toEqual([]);
});

test("an agent makes a call, but none that changes the object, removes something or is behind a tool", async () => {
  await setLevel("run");
  expect(await use("call", { id: "acme/lamp", call: "blink", arguments: { times: 2 } })).toContain('It returned "Blinked"');
  expect(asked).toEqual([["lamp", "blink", 2]]);
  for (const call of ["reset", "removeAll"]) expect(await refusal("call", { id: "acme/lamp", call })).toMatch(/cannot make this call|does not remove/);
  expect(await refusal("call", { id: "client/agent-claude", call: "setDisabled", arguments: { value: false } })).toContain("cannot make this call");
  expect(await refusal("call", { id: "mcp/agents", call: "add", arguments: { name: "Another" } })).toContain("cannot make this call");
  const garden = await running.connectPlugin("garden");
  const tools = defineType({ name: "garden.mcp-tools@1", calls: { plant: { result: "json@1" } } });
  garden.announce("mcp-tools", { type: [mcpTools, tools], outputs: { tools: { value: [] } }, onCall: { plant: (): McpAnswer => (asked.push("planted"), { text: "Planted" }) } });
  await garden.get("nobody/nothing").catch(() => {});
  expect(await refusal("call", { id: "garden/mcp-tools", call: "plant" })).toContain("cannot make this call");
  expect(asked.length).toBe(1);
});

test("an object that the role Agent may only read is out of reach, also through links, and reading it says so", async () => {
  await setLevel("run");
  await running.administrator.patch("acme/freezer", { userTags: { Protected: ["yes"] } });
  expect(await refusal("set_input", { id: "acme/freezer", input: "on", value: "false" })).toContain('needs the access level Use to "FREEZER"');
  expect(await refusal("call", { id: "acme/freezer", call: "blink", arguments: { times: 1 } })).toContain("protected");
  expect(await use("read_objects", { ids: ["acme/freezer"] })).toContain("You cannot control it, because of the tag “protected”");
  // What the freezer gives to others does not matter, and neither does a link that carries nothing.
  link("back", "acme/freezer:outputs.level", "acme/lamp:inputs.level");
  await home.get("nobody/nothing").catch(() => {});
  expect(await use("set_input", { id: "acme/lamp", input: "on", value: "true" })).toContain("on = true");
  link("there", "acme/lamp:outputs.on", "acme/freezer:inputs.on");
  await home.get("nobody/nothing").catch(() => {});
  asked.length = 0;
  expect(await refusal("set_input", { id: "acme/lamp", input: "on", value: "false" })).toContain('Links lead from "LAMP" to "FREEZER"');
  await Bun.sleep(20);
  expect(asked).toEqual([]);
});

test("what an agent has done is kept with the time, each time it is done, and is there after a restart", async () => {
  await setLevel("control");
  for (const value of ["true", "false"]) await use("set_input", { id: "acme/lamp", input: "on", value });
  const actions = async () => ((await running.administrator.get("mcp/agent-claude")) as LiveObject).outputs.actions?.value as { at: number }[];
  await until(async () => (await actions()).length === 2);
  await running.restartPlugin();
  expect(await actions()).toMatchObject([{ name: "LAMP", link: "#/explorer/acme/lamp", what: "on = false" }, { what: "on = true" }]);
  expect(Date.now() - (await actions())[0]!.at).toBeLessThan(60_000);
});
