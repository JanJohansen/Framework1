import { mcpTools, standardTypeOf, type McpAnswer, type McpTool, type Client, type Described, type LiveObject } from "../index.ts";
import type { Tool } from "./tool.ts";

/** What the services behind agents accept as the name of a tool. */
const nameOfTool = /^[a-z][a-z0-9_]{0,63}$/;

/**
 * The tools that the plugins give the agents now. Each call that a plugin has put in the list `tools` of an object with the type `mcp-tools@1` is one. The object is
 * gone when the plugin is, so nothing has to be remembered. Only plugins can give tools, since an agent does what the description of a tool tells it.
 */
export async function toolsOfPlugins(f1: Client): Promise<Tool[]> {
  const ids = Object.keys(await f1.get({ type: mcpTools.name, online: true })).sort();
  const plugins = new Set(Object.keys(await f1.get({ type: "plugin@1" })));
  const given = ids.filter((id) => plugins.has(`plugin/${id.slice(0, id.indexOf("/"))}`));
  // One can stop while it is read.
  return (await Promise.all(given.map((id) => toolsOf(f1, id).catch(() => [])))).flat();
}

async function toolsOf(f1: Client, id: string): Promise<Tool[]> {
  const [object, { calls }] = await Promise.all([f1.get(id) as Promise<LiveObject>, f1.describe(id)]);
  const listed = (object.outputs.tools?.value ?? []) as readonly McpTool[];
  return listed.flatMap(({ call, name, level }) => {
    const described = calls[call];
    if (!described || !nameOfTool.test(name)) return [];
    return [
      {
        name,
        plugin: id.slice(0, id.indexOf("/")),
        title: described.name ?? name,
        description: described.description ?? "",
        level,
        inputSchema: schemaOfArguments(described.arguments),
        run: async (f1, given) => (await f1.call(`${id}:calls.${call}`, given)) as McpAnswer,
      } satisfies Tool,
    ];
  });
}

function schemaOfArguments(described: Described["calls"][string]["arguments"] = {}): Tool["inputSchema"] {
  const properties = Object.entries(described).map(([name, { valueType, description }]) => {
    const schema = schemaOf(valueType);
    return [name, { ...schema, ...((description ?? schema.description) && { description: [description, schema.description].filter(Boolean).join(". ") }) }];
  });
  const required = Object.entries(described).flatMap(([name, { optional }]) => (optional ? [] : [name]));
  return { type: "object", properties: Object.fromEntries(properties), ...(required.length > 0 && { required }), additionalProperties: false };
}

/** A value type as JSON Schema. Every part has a type, since some of the services refuse a tool without. */
function schemaOf(valueType: unknown): { readonly type: string; readonly description?: string; readonly [name: string]: unknown } {
  const { type, unit, min, max, maxLength, maxItems, choices, items, fields } = standardTypeOf(valueType);
  if (Array.isArray(choices) && choices.length > 0) {
    const named = (choices as { value: unknown; name?: string }[]).filter(({ name }) => name !== undefined);
    return { type: typeof choices[0].value, enum: choices.map(({ value }: { value: unknown }) => value), ...(named.length > 0 && { description: named.map(({ value, name }) => `${value}: ${name}`).join(", ") }) };
  }
  switch (type) {
    case "boolean@1":
      return { type: "boolean" };
    case "number@1":
      return { type: "number", ...(min !== undefined && { minimum: min }), ...(max !== undefined && { maximum: max }), ...(unit !== undefined && { description: `In ${unit}` }) };
    case "date-time@1":
      return { type: "number", description: "Milliseconds since 1970 in UTC" };
    case "duration@1":
      return { type: "number", description: "In milliseconds" };
    case "string@1":
    case "date@1":
    case "time@1":
      return { type: "string", ...(maxLength !== undefined && { maxLength }), ...(type !== "string@1" && { description: type === "date@1" ? "Such as 2026-12-23" : "Such as 14:30" }) };
    case "list@1":
      return { type: "array", ...(maxItems !== undefined && { maxItems }), items: schemaOf(items ?? "json@1") };
    case "record@1": {
      const inside = Object.entries((fields ?? {}) as Record<string, unknown>).map(([name, field]) => [name, schemaOf(field)]);
      return { type: "object", properties: Object.fromEntries(inside), required: inside.map(([name]) => name) };
    }
    default:
      return { type: "object" };
  }
}
