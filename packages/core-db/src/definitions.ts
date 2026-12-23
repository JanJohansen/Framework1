import { F1Error, isRecord, isTypeName, type Definition, type InputDefinition, type LiveObject, type OutputDefinition, type ValueType } from "@f1/protocol";

type PortDefinition = InputDefinition | OutputDefinition;

/** The parts of a definition that describe ports, with the port types that each can have. */
const portTypes = { inputs: ["state"], outputs: ["state", "event", "stream"] };
/** Whether the ports are inputs or outputs. */
export type PortPart = keyof typeof portTypes;
export const portParts = Object.keys(portTypes) as PortPart[];

const notBuilt = ["calls", "callOuts", "config"];

/** Checks the definition of a type or of a single object, and leaves out the parts that nobody knows. */
export function readDefinition(id: string, definition: unknown): Definition {
  const refuse = (problem: string) => new F1Error("invalid", `The definition of "${id}" is refused: ${problem}`);
  if (!isRecord(definition)) throw refuse("it must be an object");
  const unbuilt = notBuilt.find((part) => Object.hasOwn(definition, part));
  if (unbuilt) throw refuse(`"${unbuilt}" is not built yet`);

  const known: Partial<Record<PortPart, Record<string, unknown>>> = {};
  for (const part of portParts) {
    const ports = definition[part];
    if (ports === undefined) continue;
    if (!isRecord(ports)) throw refuse(`"${part}" must be an object with a definition for each ${singular(part)}`);
    if (part === "outputs" && Object.hasOwn(ports, "error")) throw refuse('every object already has the output "error"');
    known[part] = Object.fromEntries(Object.entries(ports).map(([name, port]) => [name, readPort(part, name, port, refuse)]));
  }
  return known as Definition;
}

function readPort(part: PortPart, name: string, port: unknown, refuse: (problem: string) => F1Error): unknown {
  const what = `the ${singular(part)} "${name}"`;
  if (!isRecord(port) || !portTypes[part].includes(port.portType as string)) {
    throw refuse(`${what} must have the port type ${portTypes[part].join(" or ")}`);
  }
  const { portType, valueType, description } = port;
  if (description !== undefined && typeof description !== "string") throw refuse(`the description of ${what} must be a text`);
  const problem = valueType === undefined ? portType !== "event" && "it needs a value type" : problemWith(valueType);
  if (problem) throw refuse(`${what}: ${problem}`);
  return { portType, ...(valueType !== undefined && { valueType }), ...(description !== undefined && { description }) };
}

/** What one of the ports is called in a text. */
export function singular(part: PortPart): string {
  return part === "inputs" ? "input" : "output";
}

/** Does the same for a value type, whose definition says what it is based on. */
export function readValueTypeDefinition(id: string, definition: unknown): Definition {
  const valueType = isRecord(definition) ? definition.valueType : undefined;
  const problem = problemWith(valueType);
  if (problem) throw new F1Error("invalid", `The definition of "${id}" is refused: ${problem}`);
  return { valueType: valueType as ValueType };
}

/** What is wrong with the value type, or `undefined`. Options that nobody knows are kept, since a plugin can have its own. */
function problemWith(valueType: unknown): string | undefined {
  if (!isRecord(valueType)) return isTypeName(valueType) ? undefined : 'a value type is a name with a version, such as "number@1"';
  const { type, choices, items, fields } = valueType;
  if (!isTypeName(type)) return 'a value type with options needs a type with a version, such as "number@1"';
  // On an output, it would look like a real measurement. For inputs, it comes with configuration.
  if (Object.hasOwn(valueType, "default")) return "it cannot have a default value";
  if (type === "enum@1" && !(Array.isArray(choices) && choices.every((choice) => isRecord(choice) && choice.value !== undefined))) {
    return "enum@1 needs a list of choices, each with a value";
  }
  if (type === "list@1") return problemWith(items);
  if (type === "record@1") {
    if (!isRecord(fields)) return "record@1 needs a value type for each field";
    return Object.values(fields).map(problemWith).find((problem) => problem !== undefined);
  }
  return undefined;
}

/**
 * The inputs or outputs that the types of an object and its own definition describe together. Types that
 * nobody has described are passed over. Where two differ, the first counts, and `onConflict` is told.
 */
export function describedPorts<Part extends PortPart>(
  part: Part,
  { type, definition }: Pick<LiveObject, "type" | "definition">,
  findType: (name: string) => Definition | undefined,
  onConflict?: (port: string, first: string, second: string) => void,
): NonNullable<Definition[Part]> {
  const ports: Record<string, PortDefinition> = {};
  const sources = new Map<string, string>();
  const definitions = type.map((name) => ({ source: `"${name}"`, definition: findType(name) }));
  for (const { source, definition: described } of [...definitions, { source: "its own definition", definition }]) {
    for (const [name, port] of Object.entries<PortDefinition>(described?.[part] ?? {})) {
      const first = sources.get(name);
      if (first === undefined) {
        sources.set(name, source);
        ports[name] = port;
      } else if (!isSamePort(ports[name]!, port)) onConflict?.(name, first, source);
    }
  }
  return ports as NonNullable<Definition[Part]>;
}

export function isSamePort(first: PortDefinition, second: PortDefinition): boolean {
  return Bun.deepEquals(expanded(first), expanded(second));
}

/** Writes every value type in the long form, since `"boolean@1"` and `{ type: "boolean@1" }` mean the same. */
function expanded(part: unknown, isValueType = false): unknown {
  if (typeof part === "string") return isValueType ? { type: part } : part;
  if (!isRecord(part)) return part;
  const { valueType, items, fields } = part;
  const result = { ...part };
  if (valueType !== undefined) result.valueType = expanded(valueType, true);
  if (items !== undefined) result.items = expanded(items, true);
  if (isRecord(fields)) result.fields = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, expanded(field, true)]));
  return result;
}
