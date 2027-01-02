import type { McpAnswer, McpLevel, Client } from "../index.ts";

/** Something that an agent can do. The answer is a text, which an agent reads as easily as data and with fewer words. */
export interface Tool {
  readonly name: string;
  /** The plugin that gives it, or `f1` for one that is always there. */
  readonly plugin: string;
  readonly title: string;
  /** Tells the agent when to use it, and what it gets. */
  readonly description: string;
  /** The least that an agent needs to use it. */
  readonly level: McpLevel;
  /** The arguments as JSON Schema. They have been checked against it when `run` is called. */
  readonly inputSchema: { readonly type: "object"; readonly properties: Record<string, object>; readonly required?: string[]; readonly additionalProperties: false };
  /** Fails with a text that the agent can do something about. */
  run(f1: Client, given: Record<string, any>): Promise<McpAnswer>;
}
