import type { Client } from "@f1/sdk";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { startAgents, type Agents, type AgentsOptions } from "../src/plugin-server/agents.ts";

const pluginSecret = "made-up plugin";

/** The plugin beside a real hub where clients must be approved, as in daily use, with an administrator. Call `stop` at the end. */
export interface RunningAgents {
  readonly hub: TestHub;
  readonly administrator: Client;
  /** Where the MCP server is now. */
  address(): string;
  /** Does what the page does: adds an agent, and approves its client. Returns the key. */
  add(name: string): Promise<string>;
  /** Connects a client that an administrator has approved, to own objects. */
  connectApproved(name: string): Promise<Client>;
  /** Connects as another plugin, of which there is only `garden`. */
  connectPlugin(name: "garden"): Promise<Client>;
  /** Stops the plugin and starts it again, as when F1 is restarted. */
  restartPlugin(): Promise<void>;
  stop(): Promise<void>;
}

/** `firstPort` is where the MCP server is tried first. */
export async function runAgents(options: Partial<AgentsOptions> = {}, file?: string, firstPort = freePort()): Promise<RunningAgents> {
  const hub = await startTestHub({ approveAll: false, plugins: [{ name: "agents", hasServer: true }, "garden"], pluginSecret, file });
  const administrator = await hub.connect("browser-1", { secret: "made-up", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
  await hub.configure("agents/agents", { port: firstPort });
  let owner: Client;
  let agents: Agents;

  async function start() {
    owner = await hub.connect("agents", { secret: pluginSecret });
    agents = await startAgents({ f1: owner, url: hub.url, firstPause: 5, ...options });
    // Another test that runs at the same time can have taken the port. The plugin goes on trying it, so it gets another one.
    for (let triedAt = Date.now(); agents.port === undefined; await Bun.sleep(2)) {
      if (Date.now() - triedAt < 200) continue;
      await hub.configure("agents/agents", { port: freePort() });
      triedAt = Date.now();
    }
  }
  await start();

  return {
    hub,
    administrator,
    address: () => `http://127.0.0.1:${agents.port}/mcp`,
    async add(name) {
      const { key, client } = (await administrator.call("agents/agents:calls.add", { name })) as { key: string; client: string };
      await administrator.call(`${client}:calls.approve`, { administrator: true });
      // The agent then saves what the plugin needs after a restart.
      await until(async () => (await administrator.get(`agents/${client.slice("client/".length)}:config.ownPart`).catch(() => undefined)) !== undefined);
      return key;
    },
    async connectApproved(name) {
      const waits = Promise.withResolvers<void>();
      const connected = hub.connect(name, { secret: "made-up", onWaiting: () => waits.resolve() });
      await waits.promise;
      await administrator.call(`client/${name}:calls.approve`);
      return connected;
    },
    connectPlugin: (name) => hub.connect(name, { secret: pluginSecret }),
    async restartPlugin() {
      agents.stop();
      owner.close();
      await until(async () => (await administrator.get("client/agents:outputs.connections.value").catch(() => 0)) === 0);
      await start();
    },
    async stop() {
      agents.stop();
      await hub.stop();
    },
  };
}

/** A port that nobody used a moment ago. */
export function freePort(): number {
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response() });
  const { port } = server;
  void server.stop(true);
  return port!;
}

/** The time limit of the test ends it if it never happens. */
export async function until(condition: () => unknown): Promise<void> {
  while (!(await condition())) await Bun.sleep(2);
}

const usualHeaders = { "content-type": "application/json", accept: "application/json, text/event-stream" };

/** Sends one message to the MCP server as an agent does that knows a version of MCP from 2025. */
export function send(address: string, method: string, params: object = {}, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(address, { method: "POST", headers: { ...usualHeaders, ...headers }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
}

export const withKey = (key: string) => ({ authorization: `Bearer ${key}` });

/** The same as an agent that knows the version from 2026-07-28. */
export function sendModern(address: string, key: string, method: string, params: { name?: string; [name: string]: unknown } = {}): Promise<Response> {
  const version = "2026-07-28";
  const meta = { "io.modelcontextprotocol/protocolVersion": version, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
  const headers = { ...withKey(key), "mcp-method": method, "mcp-protocol-version": version, ...(params.name && { "mcp-name": params.name }) };
  return send(address, method, { ...params, _meta: meta }, headers);
}

/** What the message was answered with, whether it came as an event or not. */
export async function resultOf(response: Response): Promise<any> {
  const text = await response.text();
  if (!response.ok) throw new Error(`${response.status}: ${text}`);
  return JSON.parse(text.startsWith("event:") ? text.slice(text.indexOf("data: ") + 6) : text).result;
}

/** Uses a tool, and returns its text. Fails with the text when the tool says that it is an error. */
export async function useTool(address: string, key: string, name: string, given: object = {}): Promise<string> {
  const { content, isError } = await resultOf(await send(address, "tools/call", { name, arguments: given }, withKey(key)));
  if (isError) throw new Error(content[0].text);
  return content[0].text;
}
