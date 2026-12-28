import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LiveObject } from "@f1/sdk";
import { freePort, resultOf, runAgents, send, sendModern, until, useTool, withKey, type RunningAgents } from "./running-agents.ts";

// Who gets in to the MCP server, and for how long.
let running: RunningAgents;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "f1-agents-"));
  running = await runAgents({}, join(folder, "saved.db"));
});
afterEach(async () => {
  await running.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

const statusWith = async (key: string) => (await send(running.address(), "tools/list", {}, withKey(key))).status;

test("an agent that has been added gets the tools, with a version of MCP from 2025 and with the one from 2026", async () => {
  const key = await running.add("Claude");
  const { tools } = await resultOf(await send(running.address(), "tools/list", {}, withKey(key)));
  expect(tools.map(({ name }: { name: string }) => name)).toEqual(["find_objects", "read_objects", "read_history"]);
  const modern = await resultOf(await sendModern(running.address(), key, "tools/call", { name: "find_objects", arguments: { plugin: "agents" } }));
  expect(modern.content[0].text).toContain("agents/agent-claude");
});

test("each agent is a client of its own, which is an administrator, and its latest use is shown", async () => {
  const key = await running.add("Claude på køkken-pc");
  const { outputs } = (await running.administrator.get("client/agent-claude-pa-koekken-pc")) as LiveObject;
  expect([outputs.waiting!.value, outputs.administrator!.value]).toEqual([false, true]);
  const used = () => running.administrator.get("agents/agent-claude-pa-koekken-pc:outputs.lastUsed.value").catch(() => undefined);
  expect(await used()).toBeUndefined();
  await useTool(running.address(), key, "find_objects");
  await until(async () => Date.now() - Number(await used()) < 60_000);
});

test("it is shown where on the network an agent is, and not where the plugin is", async () => {
  const key = await running.add("Claude");
  const address = () => running.administrator.get("agents/agent-claude:outputs.networkAddress.value").catch(() => undefined);
  expect(await address()).toBeUndefined();
  await useTool(running.address(), key, "find_objects");
  await until(async () => (await address()) === "127.0.0.1");
});

test("only an administrator can add an agent, and two cannot have the same name", async () => {
  const other = await running.connectApproved("tablet");
  expect(other.call("agents/agents:calls.add", { name: "Claude" })).rejects.toThrow("administrator");
  await running.add("Claude");
  expect(running.administrator.call("agents/agents:calls.add", { name: " claude " })).rejects.toThrow("There is already an agent");
  // Another name can give the same ID.
  await running.add("Claude!");
  expect(await running.administrator.get("client/agent-claude-2:outputs.waiting.value")).toBe(false);
});

test("an agent that nobody has approved yet gets nothing", async () => {
  const { key } = (await running.administrator.call("agents/agents:calls.add", { name: "Claude" })) as { key: string };
  expect(await statusWith(key)).toBe(403);
});

test("the access is the same after a restart, without a new approval", async () => {
  const key = await running.add("Claude");
  await running.restartPlugin();
  expect(await useTool(running.address(), key, "find_objects", { text: "claude" })).toContain("agent-claude");
});

test("the key of an agent works only for the MCP server, and what F1 has saved does not show the rest of its secret", async () => {
  const key = await running.add("Claude");
  const guesses = [key, new Bun.CryptoHasher("sha256").update(`f1 agent secret: ${key}`).digest("hex")];
  for (const secret of guesses) expect(running.hub.connect("agent-claude", { secret, onWaiting: () => {} })).rejects.toThrow("agent-claude");
  expect(await running.administrator.get("agents/agent-claude:config.ownPart")).toEqual({ set: true });
  expect(await useTool(running.address(), key, "read_objects", { ids: ["agents/agent-claude"] })).not.toMatch(/ownPart = [0-9a-f]/);
  // Changing something else in the configuration leaves it as it is.
  await running.administrator.patch("agents/agent-claude", { config: { level: "look" } });
  await running.restartPlugin();
  expect(await statusWith(key)).toBe(200);
});

test("a disabled agent gets nothing until it is enabled, also after a restart", async () => {
  const key = await running.add("Claude");
  expect(await statusWith(key)).toBe(200);
  const setDisabled = (value: boolean) => running.administrator.call("client/agent-claude:calls.setDisabled", { value });
  await setDisabled(true);
  await until(async () => (await statusWith(key)) === 403);
  await running.restartPlugin();
  expect(await statusWith(key)).toBe(403);
  await setDisabled(false);
  await until(async () => (await statusWith(key)) === 200);
  expect(await useTool(running.address(), key, "find_objects")).toContain("agents/");
});

test("a withdrawn agent is forgotten, does not ask for approval again, and its name is free", async () => {
  const key = await running.add("Claude");
  expect(await statusWith(key)).toBe(200);
  await running.administrator.call("client/agent-claude:calls.setDisabled", { value: true });
  await running.administrator.call("client/agent-claude:calls.withdraw");
  await until(async () => (await statusWith(key)) === 401);
  const isGone = (id: string) => running.administrator.get(id).then(() => false, () => true);
  await until(async () => (await isGone("client/agent-claude")) && (await isGone("agents/agent-claude")));
  expect(await running.add("Claude")).not.toBe(key);
});

test("one that was withdrawn while the plugin did not run is forgotten too", async () => {
  const key = await running.add("Claude");
  await running.administrator.call("client/agent-claude:calls.setDisabled", { value: true });
  await running.restartPlugin();
  await running.administrator.call("client/agent-claude:calls.withdraw");
  await until(async () => (await statusWith(key)) === 401);
});

test("a wrong key, no key, a page of a website, a proxy, a strange name and another path are refused", async () => {
  const key = await running.add("Claude");
  const statusOf = async (headers: Record<string, string>, address = running.address()) => (await send(address, "tools/list", {}, headers)).status;
  expect(await statusOf({})).toBe(401);
  expect(await statusOf(withKey(`${key}0`))).toBe(401);
  expect(await statusOf({ ...withKey(key), origin: "https://example.com" })).toBe(403);
  expect(await statusOf({ ...withKey(key), "x-forwarded-for": "192.168.1.20" })).toBe(403);
  expect(await statusOf({ ...withKey(key), host: "f1.example.com" })).toBe(403);
  expect(await statusOf(withKey(key), running.address().replace("/mcp", "/other"))).toBe(404);
  expect(await statusOf(withKey(key))).toBe(200);
});

test("the key is not in anything that others can read", async () => {
  const key = await running.add("Claude");
  await useTool(running.address(), key, "find_objects");
  const all = Object.keys(await running.administrator.get({ online: [true, false] }));
  const texts = await Promise.all(all.map(async (id) => JSON.stringify(await running.administrator.get(id))));
  expect(texts.length).toBeGreaterThan(5);
  expect(texts.filter((text) => text.includes(key) || text.includes(key.slice(3)))).toEqual([]);
});

test("a port that somebody else uses is told on the plugin, and another one can be chosen", async () => {
  const other = Bun.serve({ port: 0, hostname: "0.0.0.0", fetch: () => new Response() });
  const problems = async () => ((await running.administrator.get("plugin/agents:outputs.error.value").catch(() => [])) ?? []) as string[];
  await running.administrator.patch("agents/agents", { config: { port: other.port! } });
  await until(async () => (await problems()).some((text) => text.includes(`port ${other.port}`)));
  const port = freePort();
  await running.administrator.patch("agents/agents", { config: { port } });
  await until(async () => (await problems()).length === 0);
  // One that becomes free is taken without anybody doing anything.
  await running.administrator.patch("agents/agents", { config: { port: other.port! } });
  await until(async () => (await problems()).length === 1);
  await other.stop(true);
  await until(async () => (await problems()).length === 0);
  await running.administrator.patch("agents/agents", { config: { port } });
  await until(() => running.address().includes(`:${port}/`));
  expect((await send(`http://127.0.0.1:${port}/mcp`, "tools/list")).status).toBe(401);
});
