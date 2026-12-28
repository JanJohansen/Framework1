import type { McpHttpHandler } from "@modelcontextprotocol/server";
import { connect, F1Error, nameFrom, type AgentAnswerAction, type AgentAnswerChange, type AgentLevel, type Client, type LiveObject, type OwnedObject, type Subscription } from "@f1/sdk";
import { agentType, type AgentAction, type AgentChange } from "../types/index.ts";
import { createKey, createOwnPart, hashOfKey, isSameHash, secretOfClient } from "./keys.ts";
import { createAgentHandler } from "./mcp-server.ts";
import type { Tool } from "./tool.ts";

/** In milliseconds. The time of the latest use is not changed more often. */
const noteUseEvery = 60_000;
/** How many of the things that an agent has changed are kept. */
const mostChanges = 20;
/** How many of the things that an agent has done are kept. */
const mostActions = 50;

export interface AgentListOptions {
  /** The client of the plugin, which owns the objects of the agents. */
  f1: Client;
  /** The address of the hub, which each agent gets a connection of its own to. */
  url: string;
  /** The address of the page, for somebody who has found F1 by that name or IP address. */
  pageAt(hostname: string): string;
  /** All the tools there are now. */
  tools(f1: Client): Promise<readonly Tool[]>;
}

/**
 * The agents that have been added, each with an object such as `agents/agent-claude` and a client with the same name. An agent exists as long as its client
 * does, so withdrawing the client is what removes it. Get the list from `openAgentList`, and call `stop` at the end.
 */
export interface AgentList {
  /** Makes an agent whose client waits for approval. The key is not kept, so this is the only time that it is known. */
  add(name: string): Promise<{ key: string; client: string }>;
  /** Answers a request with the agent that has the key. `sender` is its address on the network. */
  answer(request: Request, key: string | undefined, sender: string): Promise<Response>;
  stop(): void;
}

interface Agent {
  name: string;
  keyHash: string;
  object: OwnedObject;
  /** Finished when F1 has told its configuration, which takes a moment after a start. */
  isConfigured: Promise<void>;
  /** What F1 says about its client. */
  clientObject: Subscription<LiveObject | undefined>;
  /** Made when the key is there, which is at the first request after a start. */
  connection?: Promise<Client>;
  handler?: McpHttpHandler;
  notedUse: number;
  notedAddress?: string;
  changes: readonly AgentChange[];
  actions: readonly AgentAction[];
}

export async function openAgentList({ f1, url, pageAt, tools }: AgentListOptions): Promise<AgentList> {
  /** By the name of the client, such as `agent-claude`. */
  const agents = new Map<string, Agent>();
  /** Those that are being added. */
  const reserved = new Set<string>();

  function start(slug: string, name: string, keyHash: string, { lastUsed, networkAddress, changes = [], actions = [] }: { lastUsed?: number; networkAddress?: string; changes?: readonly AgentChange[]; actions?: readonly AgentAction[] } = {}): Agent {
    const outputs = { keyHash: { value: keyHash }, changes: { value: [...changes] }, actions: { value: [...actions] }, ...(lastUsed !== undefined && { lastUsed: { value: lastUsed } }), ...(networkAddress !== undefined && { networkAddress: { value: networkAddress } }) };
    const { promise: isConfigured, resolve } = Promise.withResolvers<void>();
    const object = f1.announce(slug, { type: [agentType], name, persist: true, tags: { client: [`client/${slug}`] }, outputs, onConfig: () => resolve() });
    const clientObject = f1.subscribe(`client/${slug}`) as Agent["clientObject"];
    const agent: Agent = { name, keyHash, object: object as unknown as OwnedObject, isConfigured, clientObject, notedUse: 0, changes, actions };
    agents.set(slug, agent);
    let wasApproved = false;
    const review = () => {
      const isWaiting = clientObject.data?.outputs.waiting?.value;
      // Withdrawn. A client that is still connected then asks for approval as a new one, which nobody has wanted.
      if (clientObject.data === undefined || (wasApproved && isWaiting === true)) return forget(slug, agent);
      if (isWaiting === false) wasApproved = true;
    };
    clientObject.ready.then(() => {
      if (agents.get(slug) !== agent) return;
      review();
      clientObject.onChange(review);
    }, () => {});
    return agent;
  }

  function disconnect({ connection, handler }: Agent) {
    void handler?.close();
    connection?.then((client) => client.close(), () => {});
  }

  function forget(slug: string, agent: Agent) {
    if (agents.get(slug) !== agent) return;
    agents.delete(slug);
    agent.clientObject.cancel();
    disconnect(agent);
    agent.object.remove();
  }

  /** `onWaiting` is called when the client is new. The connection is there when it has been approved. */
  async function connectAgent(slug: string, name: string, secret: string, onWaiting: () => void): Promise<Client> {
    const client = await connect({ url, name: slug, description: `The AI agent ${name}`, secret, onWaiting });
    client.onError((error, { about, address }) => console.error(`Agent ${name}: ${about} ${address}: ${error.message}`));
    return client;
  }

  /** Two names can give the same ID, and another client can have it already. */
  async function freeSlug(name: string): Promise<string> {
    const first = `agent-${slugFrom(name)}`;
    for (let number = 1; ; number++) {
      const slug = number === 1 ? first : `${first}-${number}`;
      if (agents.has(slug) || reserved.has(slug)) continue;
      reserved.add(slug);
      const isTaken = await f1.get(`client/${slug}`).then(() => true, () => false);
      if (!isTaken) return slug;
      reserved.delete(slug);
    }
  }

  /** The client of the agent, when it may be used now. Fails with a text for whoever has set the agent up. */
  async function clientOf(slug: string, agent: Agent, key: string): Promise<Client> {
    await agent.clientObject.ready;
    const { waiting, disabled } = agent.clientObject.data?.outputs ?? {};
    if (waiting?.value !== false) throw new F1Error("not-allowed", "This agent has not been approved in Admin");
    if (disabled?.value === true) throw new F1Error("not-allowed", "This agent has been disabled in Admin");
    const waits = Promise.withResolvers<never>();
    waits.promise.catch(() => {});
    if (!agent.connection) {
      await agent.isConfigured;
      const { ownPart } = agent.object.config;
      if (typeof ownPart !== "string") throw new F1Error("not-allowed", "This agent must be removed in Admin and added again");
      agent.connection ??= connectAgent(slug, agent.name, secretOfClient(key, ownPart), () => waits.reject(new F1Error("not-allowed", "This agent waits in Admin")));
      agent.connection.catch(() => (agent.connection = undefined));
    }
    const client = await Promise.race([agent.connection, waits.promise]);
    if (client.connection === "connected") return client;
    if (client.connection === "closed") agent.connection = agent.handler = undefined;
    throw new F1Error("offline", "Framework1 is not ready. Try again in a moment");
  }

  function noteUse(agent: Agent, sender: string) {
    const now = Date.now();
    if (now - agent.notedUse < noteUseEvery && sender === agent.notedAddress) return;
    agent.notedUse = now;
    agent.notedAddress = sender;
    agent.object.patch({ outputs: { lastUsed: { value: now }, networkAddress: { value: sender } } });
  }

  /** The same thing is there only once, however many times the agent has changed it. */
  function noteChange(agent: Agent, changed: AgentAnswerChange) {
    agent.changes = [{ at: Date.now(), ...changed }, ...agent.changes.filter(({ link }) => link !== changed.link)].slice(0, mostChanges);
    agent.object.patch({ outputs: { changes: { value: agent.changes } } });
  }

  /** Each time counts here, since it says what happened in the home and when. */
  function noteAction(agent: Agent, did: AgentAnswerAction) {
    agent.actions = [{ at: Date.now(), ...did }, ...agent.actions].slice(0, mostActions);
    agent.object.patch({ outputs: { actions: { value: agent.actions } } });
  }

  const saved = await Promise.all(Object.keys(await f1.get({ owner: f1.name, type: agentType.name })).map((id) => f1.get(id) as Promise<LiveObject>));
  for (const { id, name, outputs } of saved) start(id.slice(f1.name.length + 1), name ?? id, outputs.keyHash!.value as string, { lastUsed: outputs.lastUsed?.value as number | undefined, networkAddress: outputs.networkAddress?.value as string | undefined, changes: outputs.changes?.value as AgentChange[] | undefined, actions: outputs.actions?.value as AgentAction[] | undefined });

  return {
    async add(given) {
      const name = nameFrom(given, "An agent");
      if ([...agents.values()].some((agent) => agent.name.toLowerCase() === name.toLowerCase())) throw new F1Error("conflict", `There is already an agent called "${name}"`);
      const slug = await freeSlug(name);
      try {
        const [key, ownPart] = [createKey(), createOwnPart()];
        const waits = Promise.withResolvers<void>();
        const connection = connectAgent(slug, name, secretOfClient(key, ownPart), waits.resolve);
        await Promise.race([waits.promise, connection]);
        const agent = start(slug, name, hashOfKey(key));
        agent.connection = connection;
        connection.catch(() => (agent.connection = undefined));
        // Only an administrator may change a configuration, and the agent is one when it has been approved. F1 then gives the text to nobody but the plugin. An earlier
        // agent with the same name can have left its level.
        connection.then((client) => client.patch(agent.object.id, { config: { ownPart, level: null } })).catch((error) => console.error(`Agent ${name} works only until the plugin starts again: ${error.message}`));
        await agent.clientObject.ready;
        return { key, client: `client/${slug}` };
      } finally {
        reserved.delete(slug);
      }
    },

    async answer(request, key, sender) {
      const hash = hashOfKey(key ?? "");
      const [slug, agent] = [...agents].find(([, { keyHash }]) => isSameHash(keyHash, hash)) ?? [];
      if (!key || !slug || !agent) return new Response("The key is missing or wrong", { status: 401, headers: { "www-authenticate": "Bearer" } });
      let client: Client;
      try {
        client = await clientOf(slug, agent, key);
      } catch (error) {
        return new Response((error as Error).message, { status: error instanceof F1Error && error.code === "not-allowed" ? 403 : 503 });
      }
      noteUse(agent, sender);
      agent.handler ??= createAgentHandler({
        client: () => client,
        // Until F1 has told the configuration, which takes a moment after a start, the agent can only look.
        level: () => (agent.object.config.level as AgentLevel | undefined) ?? "look",
        tools,
        pageAt,
        onChanged: (changed) => noteChange(agent, changed),
        onDone: (did) => noteAction(agent, did),
      });
      return agent.handler.fetch(request);
    },

    stop() {
      for (const agent of agents.values()) {
        agent.clientObject.cancel();
        disconnect(agent);
      }
      agents.clear();
    },
  };
}

/** What a name is in an ID, such as `claude-pa-koekken-pc`. */
function slugFrom(name: string): string {
  const plain = name.toLowerCase().replaceAll("ø", "oe").replaceAll("æ", "ae").replaceAll("ß", "ss").normalize("NFKD").replace(/\p{Mark}/gu, "");
  return plain.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "unnamed";
}
