import { F1Error, type Scope } from "@f1/sdk";
import { endsOfLink, type FlowGraph } from "../types/flow-graph.ts";

interface RefusedObject {
  readonly id: string;
  readonly name?: string;
  readonly reason: string;
}

/**
 * Refuses what a client wants to do with a flow when its role follows links, as that of AI agents does, and it may not use the flow or something that the flow graphs
 * have links to. It could otherwise control through a flow what it cannot control itself, and could also take away what looks after it. F1 checks the links that
 * are there, and the flow engine those that are only drawn. Nothing is refused for other roles.
 */
export async function requireUse(f1: Pick<Scope, "call">, client: string, flow: { readonly id: string; readonly name: string }, flowGraphs: readonly (FlowGraph | undefined)[]): Promise<void> {
  const targets = flowGraphs.flatMap((flowGraph) => (flowGraph?.links ?? []).flatMap((link) => endsOfLink(flow.id, flowGraph!, link)?.to ?? []));
  const objects = [...new Set([flow.id, ...targets.map((address) => address.slice(0, address.indexOf(":")))])];
  const refused = (await f1.call("f1/roles:calls.refusedObjects", { client, objects })) as RefusedObject[];
  if (refused.length === 0) return;
  const own = refused.find(({ id }) => id === flow.id);
  const textOf = ({ name, reason }: RefusedObject) => `${name ?? "something"}, because of ${reason}`;
  const about = own ? `The role of ${client} may not use the flow ${flow.name}, because of ${own.reason}` : `The flow ${flow.name} has links to what the role of ${client} may not use: ${[...new Set(refused.map(textOf))].join("; ")}`;
  throw new F1Error("not-allowed", `${about}. Do not look for another way`);
}
