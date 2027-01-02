import { createHmac } from "node:crypto";
import { connect, defineType, type Client, type LiveObject, type McpLevel, type Subscription } from "@f1/sdk";
import { aboutControlling, aboutObjects, aboutTexts, allTools, problemWithArguments, type Tool } from "@f1/sdk/agent-tools";
import type { AgentTool, ToolAnswer } from "@f1/orchestrator-sdk";
import { clientOfDefinition, type AgentAction, type OfferedTool } from "../types/own-types.ts";
import type { Definitions } from "./definitions.ts";

const clientsType = defineType({
  name: "orchestrator.agent-clients@1",
  names: { one: "Clients of agents" },
  isSystem: true,
  description: "Keeps the secret with which the clients of the agent definitions connect",
  config: { secret: { valueType: "string@1", secret: true, name: "Secret", description: "F1 makes it by itself. If it is changed, the clients of the agent definitions must be removed in Admin and approved again" } },
});

/** Those of a harness or of the orchestrator itself. A tool of a plugin with such a name would take its place. */
const reservedNames = new Set(["report", "ask_person", "list_colleagues", "ask", "give_task", "read_file", "write_file", "find_in_files", "run_command"]);
const actingLevels: readonly McpLevel[] = ["control", "run"];
const idOf = ({ plugin, name }: Tool) => `${plugin}/${name}`;

export interface F1ToolsOptions {
  /** The address of the hub, which each definition with tools gets a connection of its own to. */
  readonly url: string;
  readonly definitions: Definitions;
}

/**
 * The tools with which agents use F1 itself, such as reading and controlling objects. Get them with `startF1Tools`. An agent has those that its definition lists, and no others.
 *
 * Each definition with tools has a client of its own, which an administrator approves with a role. F1 then refuses what that role may not do, such as controlling an object with the
 * tag `protected`, whatever the model has been talked into.
 */
export interface F1Tools {
  /** All that a definition can choose now. */
  offered(): Promise<readonly OfferedTool[]>;
  /** What a harness is told when a session of an agent with this definition begins. */
  toolsOf(definition: string): Promise<{ tools: readonly AgentTool[]; instructions?: string }>;
  /** `undefined` when the definition does not have the tool now, also when the agent was told about it earlier. `onDone` is called when something has been done or changed. */
  use(definition: string, name: string, given: Record<string, unknown>, onDone: (action: AgentAction) => void): Promise<ToolAnswer | undefined>;
  /** Called whenever a definition has changed. */
  review(): void;
  stop(): void;
}

interface Connected {
  readonly connecting: Promise<Client>;
  client?: Client;
  /** Why it could not connect. */
  problem?: string;
  /** What F1 says about the client. */
  readonly object: Subscription<LiveObject | undefined>;
}

export function startF1Tools(f1: Client, { url, definitions }: F1ToolsOptions): F1Tools {
  const clients = new Map<string, Connected>();
  let isStopped = false;
  const { promise: secret, resolve: knowSecret } = Promise.withResolvers<string>();
  const keeper = f1.announce("agent-clients", {
    type: [clientsType],
    name: "Clients of agents",
    async onConfig({ secret: saved }) {
      if (typeof saved === "string" && saved) return knowSecret(saved);
      const made = crypto.getRandomValues(new Uint8Array(32)).toHex();
      // It is used only when it has been saved, since the client would otherwise be refused after a restart.
      await f1.patch(keeper.id, { config: { secret: made } } as never).then(() => knowSecret(made), (error: Error) => console.error(`The secret of the agents could not be saved: ${error.message}`));
    },
  });

  const isWanted = (definition: string) => Boolean(definitions.get(definition)?.tools?.length);

  function open(definition: string): Connected {
    const name = clientOfDefinition(definition);
    const connecting = secret.then((known) => connect({ url, name, description: `AI agents with the definition ${definitions.get(definition)?.name ?? definition}`, secret: createHmac("sha256", known).update(name).digest("hex"), onWaiting: () => {} }));
    const connected: Connected = { connecting, object: f1.subscribe(`client/${name}`) as Connected["object"] };
    connecting.then(
      (client) => {
        // The definition can have lost its tools while the client waited.
        if (isStopped || !isWanted(definition)) {
          clients.delete(definition);
          return client.close();
        }
        client.onError((error, { about, address }) => console.error(`${name}: ${about} ${address}: ${error.message}`));
        connected.client = client;
      },
      (error: Error) => (connected.problem = error.message),
    );
    return connected;
  }

  function close(definition: string) {
    const connected = clients.get(definition);
    clients.delete(definition);
    connected?.client?.close();
    connected?.object.cancel();
  }

  function review() {
    if (isStopped) return;
    // One that still waits for approval cannot be closed. It is kept, so that there are not two when the definition gets tools again.
    for (const [id, { client, problem }] of [...clients]) if (!isWanted(id) && (client || problem !== undefined)) close(id);
    for (const id of definitions.ids().filter(isWanted)) if (!clients.has(id)) clients.set(id, open(id));
  }

  /** The client of a definition when it may be used now, or why it may not, for the model. */
  async function clientOf(definition: string): Promise<Client | string> {
    const connected = clients.get(definition);
    if (!connected) return "You have no tools of F1 any more.";
    await connected.object.ready;
    const { waiting, refused, disabled } = connected.object.data?.outputs ?? {};
    if (refused?.value === true) return "An administrator has refused to let you use F1.";
    if (disabled?.value === true) return "An administrator has disabled your access to F1.";
    if (waiting?.value === true) return "You cannot use F1 yet. An administrator must first approve it, on the page of your agent definition or in Admin.";
    if (connected.client?.connection === "connected") return connected.client;
    if (connected.client?.connection === "closed" || connected.problem !== undefined) {
      // Such as when the client was removed in Admin. It then asks for approval again.
      const { problem } = connected;
      close(definition);
      review();
      return `F1 cannot be used now${problem ? `: ${problem}` : ""}. Try again in a moment.`;
    }
    return "F1 is not ready. Try again in a moment.";
  }

  /** Two plugins can have chosen the same name. The first one has it. */
  async function available(): Promise<readonly Tool[]> {
    const known = new Set(reservedNames);
    return (await allTools(f1)).filter(({ name }) => !known.has(name) && known.add(name));
  }
  const chosenBy = async (definition: string) => {
    const chosen = new Set(definitions.get(definition)?.tools);
    return chosen.size === 0 ? [] : (await available()).filter((tool) => chosen.has(idOf(tool)));
  };

  return {
    offered: async () => (await available()).map((tool) => ({ id: idOf(tool), plugin: tool.plugin, title: tool.title, description: tool.description, level: tool.level })),
    async toolsOf(definition) {
      const chosen = await chosenBy(definition);
      if (chosen.length === 0) return { tools: [] };
      return {
        tools: chosen.map(({ name, description, inputSchema }) => ({ name, description, parameters: inputSchema })),
        instructions: [
          `You can use Framework1 (F1), where everything, such as a lamp, a flow or a dashboard, is an object with an ID. ${aboutObjects}`,
          ...(chosen.some(({ level }) => actingLevels.includes(level)) ? [aboutControlling] : []),
          aboutTexts,
          `All times are in the time zone ${Intl.DateTimeFormat().resolvedOptions().timeZone}.`,
        ].join("\n\n"),
      };
    },
    async use(definition, name, given, onDone) {
      const tool = (await chosenBy(definition)).find((each) => each.name === name);
      if (!tool) return undefined;
      const problem = problemWithArguments(tool.inputSchema, given);
      if (problem !== undefined) return { text: problem, failed: true };
      const client = await clientOf(definition);
      if (typeof client === "string") return { text: client, failed: true };
      const { text, changed, did } = await tool.run(client, given);
      if (changed) onDone({ at: Date.now(), name: changed.name, link: changed.link, what: tool.title });
      if (did) onDone({ at: Date.now(), name: did.name, link: did.link, what: did.what });
      return { text };
    },
    review,
    stop() {
      isStopped = true;
      for (const id of [...clients.keys()]) close(id);
    },
  };
}
