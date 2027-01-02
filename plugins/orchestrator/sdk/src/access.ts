/** What the role Agent may do with agents, teams and model providers. For the description of an app that can have these plugins. */

/** Without their versions. */
const readByAgents = ["agent-clients", "agent-definition", "agent-definitions", "agent-tools", "job-counts", "log", "members", "project", "projects", "question", "settings", "task", "team", "team-definition", "team-definitions", "teams", "usage", "user-request"];

/**
 * An agent that can make calls could otherwise give itself more tools, allow its own commands, answer its own questions, or send the key of a model provider to another address. Use of an
 * agent lets it make a flow that is linked to one, and refuses all calls, since these need Change.
 */
export const agentTypeRules: readonly { readonly type: string; readonly level: "read" | "use" }[] = [
  { type: "orchestrator.member", level: "use" },
  ...readByAgents.map((type) => ({ type: `orchestrator.${type}`, level: "read" as const })),
  { type: "model-provider", level: "read" },
  { type: "model-providers.proxy", level: "read" },
];
