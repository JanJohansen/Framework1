import { pluginConfiguration, type Client } from "@f1/sdk";
import { agentsType } from "../types/index.ts";
import { makeCall, setInput } from "./control.ts";
import { openAgentList } from "./agent-list.ts";
import { findObjects } from "./find-objects.ts";
import { toolsOfPlugins } from "./plugin-tools.ts";
import { readHistory } from "./read-history.ts";
import { readObjects } from "./read-objects.ts";
import { plainAddress, whyRefused } from "./who-may-connect.ts";

/** What there is for every agent with the level for it, whichever plugins there are. */
const commonTools = [findObjects, readObjects, readHistory, setInput, makeCall];
const longestPause = 60_000;

export interface AgentsOptions {
  /** The client of the plugin. */
  f1: Client;
  /** The address of the hub, for the connections of the agents. */
  url: string;
  /** Names that agents may find F1 by, besides an IP address and the name of the computer. */
  names?: readonly string[];
  /** Whether a proxy gives the page of F1 HTTPS at `names`. Agents do not come through it. */
  hasProxy?: boolean;
  /** In milliseconds. How long to wait the first time before a port that is taken is tried again. A test uses a shorter time. */
  firstPause?: number;
}

/**
 * The MCP server, where AI agents look around in F1. `startAgents` announces the object that adds agents, and listens on the port in its configuration. When
 * the port is taken, the plugin says so and tries again by itself.
 */
export interface Agents {
  /** Where it listens, or `undefined` while it does not. */
  readonly port: number | undefined;
  stop(): void;
}

export async function startAgents({ f1, url, names = [], hasProxy = false, firstPause = 1000 }: AgentsOptions): Promise<Agents> {
  const list = await openAgentList({
    f1,
    url,
    // The page is where the hub is. A proxy gives HTTPS only at the names.
    pageAt: (hostname) => (hasProxy && names.some((name) => name.toLowerCase() === hostname) ? `https://${hostname}` : `http://${hostname}:${new URL(url).port}`),
    tools: async (client) => [...commonTools, ...(await toolsOfPlugins(client))],
  });
  let server: Bun.Server<undefined> | undefined;
  let nextAttempt: Timer | undefined;
  let isStopped = false;

  async function respond(request: Request, sender: string): Promise<Response> {
    const refusal = whyRefused(request.headers, sender, names);
    if (refusal !== undefined) return new Response(refusal, { status: 403 });
    if (new URL(request.url).pathname !== "/mcp") return new Response("Agents connect to /mcp", { status: 404 });
    return list.answer(request, /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1], plainAddress(sender));
  }

  function show(problem?: string) {
    if (problem !== undefined) console.error(`Agents plugin: ${problem}`);
    f1.plugin.patch({ outputs: { error: { value: problem === undefined ? [] : [problem] } } });
    object.patch({ outputs: { port: { value: server?.port ?? null } } });
  }

  async function stopListening() {
    clearTimeout(nextAttempt);
    const last = server;
    server = undefined;
    await last?.stop(true);
  }

  function listen(port: number, pause = firstPause) {
    if (isStopped) return;
    try {
      // An agent can wait for news on a connection that has no other traffic. The library sends something every 15 seconds.
      server = Bun.serve({ port, hostname: "0.0.0.0", idleTimeout: 60, fetch: (request, server) => respond(request, server.requestIP(request)?.address ?? "") });
      show();
    } catch (error) {
      const isTaken = (error as { code?: string }).code === "EADDRINUSE";
      show(isTaken ? `Agents cannot connect, because another program uses port ${port}. Choose another one in Admin, under Configuration` : `Agents cannot connect on port ${port}: ${(error as Error).message}`);
      nextAttempt = setTimeout(() => listen(port, Math.min(pause * 2, longestPause)), pause);
    }
  }

  const object = f1.announce("agents", {
    type: [agentsType, pluginConfiguration],
    name: "Agents",
    onCall: { add: ({ name }) => list.add(name) },
    async onConfig({ port }) {
      if (server?.port === port) return;
      await stopListening();
      listen(port);
    },
  });

  return {
    get port() {
      return server?.port;
    },
    stop() {
      isStopped = true;
      void stopListening();
      list.stop();
    },
  };
}
