import type { AgentAnswer, AgentLevel, Client } from "@f1/sdk";

/** Something that an agent can do. The answer is a text, which an agent reads as easily as data and with fewer words. */
export interface Tool {
  readonly name: string;
  readonly title: string;
  /** Tells the agent when to use it, and what it gets. */
  readonly description: string;
  /** The least that an agent needs to use it. */
  readonly level: AgentLevel;
  /** The arguments as JSON Schema. They have been checked against it when `run` is called. */
  readonly inputSchema: { readonly type: "object"; readonly properties: Record<string, object>; readonly required?: string[]; readonly additionalProperties: false };
  /** Fails with a text that the agent can do something about. */
  run(f1: Client, given: Record<string, any>): Promise<AgentAnswer>;
}
