import { F1Error, isRecord, isTypeName, type Definition, type LiveObject, type OutputDefinition, type ValueType } from "@f1/protocol";

const portTypes = ["state", "event", "stream"];
const notBuilt = ["inputs", "calls", "callOuts", "config"];

/** Checks the definition of a type or of a single object, and leaves out the parts that nobody knows. */
export function readDefinition(id: string, definition: unknown): Definition {
  const refuse = (problem: string) => new F1Error("invalid", `The definition of "${id}" is refused: ${problem}`);
  if (!isRecord(definition)) throw refuse("it must be an object");
  const unbuilt = notBuilt.find((part) => Object.hasOwn(definition, part));
  if (unbuilt) throw refuse(`"${unbuilt}" is not built yet`);
  const { outputs } = definition;
  if (outputs === undefined) return {};
  if (!isRecord(outputs)) throw refuse('"outputs" must be an object with a definition for each output');

  const known: Record<string, OutputDefinition> = {};
  for (const [name, output] of Object.entries(outputs)) {
    if (name === "error") throw refuse('every object already has the output "error"');
    if (!isRecord(output) || !portTypes.includes(output.portType as string)) {
      throw refuse(`the output "${name}" must have one of the port types ${portTypes.join(", ")}`);
    }
    const { portType, valueType, description } = output;
    if (description !== undefined && typeof description !== "string") throw refuse(`the description of "${name}" must be a text`);
    const problem = valueType === undefined ? portType !== "event" && "it needs a value type" : problemWith(valueType);
    if (problem) throw refuse(`the output "${name}": ${problem}`);
    known[name] = { portType, ...(valueType !== undefined && { valueType }), ...(description !== undefined && { description }) } as OutputDefinition;
  }
  return { outputs: known };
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
  // It would look like a real measurement. Default values are for configuration and inputs, which are not built yet.
  if (Object.hasOwn(valueType, "default")) return "an output cannot have a default value";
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
 * The outputs that the types of an object and its own definition describe together. Types that nobody
 * has described are passed over. Where two differ, the first counts, and `onConflict` is told.
 */
export function describedOutputs(
  { type, definition }: Pick<LiveObject, "type" | "definition">,
  findType: (name: string) => Definition | undefined,
  onConflict?: (output: string, first: string, second: string) => void,
): Record<string, OutputDefinition> {
  const outputs: Record<string, OutputDefinition> = {};
  const sources = new Map<string, string>();
  const definitions = type.map((name) => ({ source: `"${name}"`, definition: findType(name) }));
  for (const { source, definition: described } of [...definitions, { source: "its own definition", definition }]) {
    for (const [name, output] of Object.entries(described?.outputs ?? {})) {
      const first = sources.get(name);
      if (first === undefined) {
        sources.set(name, source);
        outputs[name] = output;
      } else if (!isSameOutput(outputs[name]!, output)) onConflict?.(name, first, source);
    }
  }
  return outputs;
}

export function isSameOutput(first: OutputDefinition, second: OutputDefinition): boolean {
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
