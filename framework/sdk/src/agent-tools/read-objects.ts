import { accessOfClient, allows, F1Error, linkType, momentText, readAccessRules, ruleText, valueTypeText, type Client, type Described, type LiveObject } from "../index.ts";
import { valueForAgent } from "./texts.ts";
import type { Tool } from "./tool.ts";

const mostObjects = 20;
const mostLinks = 40;

type Port = { portType?: string; valueType?: unknown; name?: string; description?: string; severalSenders?: boolean };

const isStream = (port: unknown) => (port as Port | undefined)?.portType === "stream";

export const readObjects: Tool = {
  name: "read_objects",
  plugin: "f1",
  level: "look",
  title: "Read objects",
  description:
    "Reads objects as they are now: outputs with their values, units and since when, inputs that can be set, calls with their arguments, tags, errors, and the links to and from them. Ask for several at once, such as all lamps in a room.",
  inputSchema: {
    type: "object",
    properties: { ids: { type: "array", items: { type: "string" }, minItems: 1, maxItems: mostObjects, description: "IDs from find_objects" } },
    required: ["ids"],
    additionalProperties: false,
  },
  async run(f1, { ids }) {
    const role = (await f1.get(`client/${f1.name}:outputs.role.value`)) as string;
    const rules = readAccessRules(((await f1.get(role)) as LiveObject).outputs);
    /** Which rule keeps the agent from using the object, if one does. */
    const whyNotUsed = (object: LiveObject) => {
      const { level, reason } = accessOfClient({ name: f1.name, role, rules }, object);
      return allows(level, "use") ? undefined : ruleText(reason);
    };
    return { text: (await Promise.all((ids as string[]).map((id) => readObject(f1, id, whyNotUsed)))).join("\n\n") };
  },
};

async function readObject(f1: Client, id: string, whyNot: (object: LiveObject) => string | undefined): Promise<string> {
  let object: LiveObject;
  let described: Described;
  try {
    object = (await f1.get(id)) as LiveObject;
    described = await f1.describe(id);
  } catch (error) {
    if (error instanceof F1Error && error.code === "not-found") return `${id} does not exist`;
    throw error;
  }
  const { name, description, type, tags = {}, userTags = {}, online, inputs = {}, calls = {} } = object;
  const outputs = object.outputs ?? {};
  const whyNotUsed = whyNot(object);
  const errors = (outputs.error?.value ?? []) as string[];
  const tagLines = [...Object.entries(tags), ...Object.entries(userTags)].map(([tag, values]) => `${tag}: ${values.join(", ")}`);
  const outputNames = [...new Set([...Object.keys(described.outputs), ...Object.keys(outputs)])];
  return [
    `${id}${name ? `: ${name}` : ""}${online ? "" : " (offline, so the values can be old)"}`,
    description,
    whyNotUsed === undefined ? undefined : `You cannot control it, because of ${whyNotUsed}`,
    `Types: ${type.join(", ")}`,
    ...section("Tags", tagLines),
    ...section("Errors", errors),
    ...section("Outputs", outputNames.map((output) => outputLine(output, described.outputs[output], outputs[output]))),
    ...section("Inputs that take a stream, through a link", Object.keys(described.inputs).filter((input) => isStream(described.inputs[input])).map((input) => streamInputLine(input, described.inputs[input] as Port))),
    ...section("Inputs, which can be set", Object.keys(inputs).filter((input) => !isStream(described.inputs[input])).map((input) => lineOf(input, described.inputs[input], valueTypeText((described.inputs[input] as Port | undefined)?.valueType)))),
    ...section("Calls", Object.keys(calls).map((call) => callLine(call, described.calls[call]))),
    ...section("Links", await linksOf(f1, id)),
  ]
    .filter((line) => line !== undefined)
    .join("\n");
}

function section(title: string, lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : [`${title}:`, ...lines.map((line) => `- ${line}`)];
}

/** The first text says what it is now, and the rest what it means. */
function lineOf(start: string, port: Port | undefined, type: string): string {
  const meaning = [port?.name, port?.description].filter(Boolean).join(": ");
  return [start, type, meaning].filter(Boolean).join(" | ");
}

function streamInputLine(name: string, port: Port): string {
  return lineOf(name, port, `${valueTypeText(port.valueType)}${port.severalSenders ? ", accepts several senders" : ""}`);
}

function outputLine(name: string, given: unknown, output: LiveObject["outputs"][string] | undefined): string {
  const port = given as Port | undefined;
  const type = valueTypeText(port?.valueType);
  if (port?.portType === "stream") return lineOf(name, port, `stream of ${type}`);
  if (port?.portType === "event") return lineOf(name, port, port.valueType === undefined ? "event" : `event with ${type}`);
  if (output?.value === undefined || output.value === null) return lineOf(output?.onDemand ? `${name} is computed only while somebody subscribes to it` : `${name} is not known`, port, type);
  return lineOf(`${name} = ${valueForAgent(output.value, port?.valueType)}${output.ts === undefined ? "" : `, since ${momentText(output.ts)}`}`, port, type);
}

function callLine(name: string, call: Described["calls"][string] | undefined): string {
  const given = Object.entries(call?.arguments ?? {}).map(([argument, { valueType, optional }]) => `${argument}${optional ? "?" : ""}: ${valueTypeText(valueType)}`);
  return [`${name}(${given.join(", ")})`, call?.description].filter(Boolean).join(" | ");
}

async function linksOf(f1: Client, id: string): Promise<string[]> {
  const found = Object.keys(await f1.get({ type: linkType, tags: { links: id } }));
  // One can be removed while the others are read.
  const links = await Promise.all(found.slice(0, mostLinks).map((link) => (f1.get(link) as Promise<LiveObject>).catch(() => undefined)));
  const lines = links.filter((link) => link !== undefined).map(({ id: link, from, to, outputs }) => {
    const problems = (outputs?.error?.value ?? []) as string[];
    return [`${from} → ${to}`, link, outputs?.disabled?.value === true && "disabled", ...problems].filter(Boolean).join(" | ");
  });
  return found.length > mostLinks ? [...lines, `${found.length - mostLinks} more`] : lines;
}
