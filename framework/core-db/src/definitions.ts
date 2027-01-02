import {
  F1Error,
  isRecord,
  isReservedArgument,
  isTypeName,
  levelOfCall,
  portGroups,
  problemWithValue,
  type CallDefinition,
  type ConfigDefinition,
  type Definition,
  type InputDefinition,
  type LiveObject,
  type OutputDefinition,
  type PortGroup,
  type TypeNaming,
  type ValueType,
} from "@f1/protocol";

type PortDefinition = InputDefinition | OutputDefinition | CallDefinition;

/** The port types that inputs and outputs can have. */
const portTypes = { inputs: ["state", "stream"], outputs: ["state", "event", "stream"] };
/** The parts of a definition that describe ports, with what one of them is called in a text. */
const singulars = { inputs: "input", outputs: "output", calls: "call" };
export type PortPart = keyof typeof singulars;
export const portParts = Object.keys(singulars) as PortPart[];

/** What a call can need. Reading needs no call. */
const callLevels = ["use", "change", "administer"];
const notBuilt = ["outgoingCalls"];
type Refuse = (problem: string) => F1Error;

/** Checks the definition of a type or of a single object, and leaves out the parts that nobody knows. */
export function readDefinition(id: string, definition: unknown): Definition {
  const refuse: Refuse = (problem) => new F1Error("invalid", `The definition of "${id}" is refused: ${problem}`);
  if (!isRecord(definition)) throw refuse("it must be an object");
  const unbuilt = notBuilt.find((part) => Object.hasOwn(definition, part));
  if (unbuilt) throw refuse(`"${unbuilt}" is not built yet`);

  const known: Partial<Record<PortPart, Record<string, unknown>>> & { config?: Record<string, ConfigDefinition> } = {};
  for (const part of portParts) {
    const ports = definition[part];
    if (ports === undefined) continue;
    if (!isRecord(ports)) throw refuse(`"${part}" must be an object with a definition for each ${singular(part)}`);
    if (part === "outputs" && Object.hasOwn(ports, "error")) throw refuse('every object already has the output "error"');
    const read = (name: string, port: unknown) => (part === "calls" ? readCall(name, port, refuse) : readPort(part, name, port, refuse));
    known[part] = Object.fromEntries(Object.entries(ports).map(([name, port]) => [name, read(name, port)]));
  }
  if (definition.config !== undefined) known.config = readConfigFields(definition.config, refuse);
  return known as Definition;
}

/** Reads what the definition of a type says that people call it, if it says anything. */
export function readTypeNaming(id: string, definition: unknown): TypeNaming | undefined {
  const names = isRecord(definition) ? definition.names : undefined;
  if (names === undefined) return undefined;
  const isText = (text: unknown): text is string => typeof text === "string" && text.trim() !== "";
  if (!isRecord(names) || !isText(names.one) || !(names.several === undefined || isText(names.several))) {
    throw new F1Error("invalid", `The definition of "${id}" is refused: "names" must have a text for "one", and can have one for "several"`);
  }
  const { one, several } = names;
  return { one, ...(several !== undefined && { several }) };
}

/** Reads whether the definition of a type says that its objects are system objects. */
export function readIsSystem(id: string, definition: unknown): boolean {
  const isSystem = isRecord(definition) ? definition.isSystem : undefined;
  if (isSystem !== undefined && typeof isSystem !== "boolean") throw new F1Error("invalid", `The definition of "${id}" is refused: "isSystem" must be true or false`);
  return isSystem === true;
}

function readPort(part: keyof typeof portTypes, name: string, port: unknown, refuse: Refuse): unknown {
  const what = `the ${singular(part)} "${name}"`;
  if (!isRecord(port) || !portTypes[part].includes(port.portType as string)) {
    throw refuse(`${what} must have the port type ${portTypes[part].join(" or ")}`);
  }
  const { portType, valueType, name: shownName, description, group, recording, severalSenders } = port;
  requireName(what, shownName, refuse);
  requireDescription(what, description, refuse);
  requireGroup(what, group, refuse);
  const problem = valueType === undefined ? portType !== "event" && "it needs a value type" : problemWith(valueType);
  if (problem) throw refuse(`${what}: ${problem}`);
  if (recording !== undefined && (part !== "outputs" || typeof recording !== "boolean")) throw refuse(`"recording" of ${what} must be true or false, and only outputs can have it. Which policy applies follows from the value type`);
  if (severalSenders !== undefined && (part !== "inputs" || portType !== "stream" || typeof severalSenders !== "boolean")) throw refuse(`"severalSenders" of ${what} must be true or false, and only an input that takes a stream can have it`);
  return {
    portType,
    ...(valueType !== undefined && { valueType }),
    ...(shownName !== undefined && { name: shownName }),
    ...(description !== undefined && { description }),
    ...(group !== undefined && { group }),
    ...(recording !== undefined && { recording }),
    // Left out when it is false, which means the same.
    ...(severalSenders && { severalSenders }),
  };
}

function requireGroup(what: string, group: unknown, refuse: Refuse): void {
  if (group !== undefined && !portGroups.includes(group as PortGroup)) throw refuse(`"group" of ${what} must be ${portGroups.join(" or ")}`);
}

function readCall(name: string, call: unknown, refuse: Refuse): CallDefinition {
  const what = `the call "${name}"`;
  if (!isRecord(call)) throw refuse(`${what} must be an object`);
  const { name: shownName, description, group, arguments: described, result, accessLevel, forAdministrators } = call;
  requireName(what, shownName, refuse);
  requireDescription(what, description, refuse);
  requireGroup(what, group, refuse);
  if (described !== undefined && !isRecord(described)) throw refuse(`the arguments of ${what} must be an object with a definition for each`);
  if (forAdministrators !== undefined && typeof forAdministrators !== "boolean") throw refuse(`"forAdministrators" of ${what} must be true or false`);
  if (accessLevel !== undefined && !callLevels.includes(accessLevel as string)) throw refuse(`"accessLevel" of ${what} must be ${callLevels.join(", ")}`);
  const problem = result === undefined ? undefined : problemWith(result);
  if (problem) throw refuse(`the result of ${what}: ${problem}`);
  const known = described && Object.fromEntries(Object.entries(described).map(([argument, given]) => [argument, readArgument(what, argument, given, refuse)]));
  return {
    ...(shownName !== undefined && { name: shownName as string }),
    ...(description !== undefined && { description: description as string }),
    ...(group !== undefined && { group: group as PortGroup }),
    ...(known && { arguments: known }),
    ...(result !== undefined && { result: result as ValueType }),
    ...(accessLevel !== undefined && { accessLevel: accessLevel as CallDefinition["accessLevel"] }),
    ...(forAdministrators && { forAdministrators }),
  };
}

function readArgument(call: string, name: string, argument: unknown, refuse: Refuse) {
  const what = `the argument "${name}" of ${call}`;
  if (isReservedArgument(name)) throw refuse(`${what} begins with "f1", and Framework1 has reserved such names`);
  if (!isRecord(argument)) throw refuse(`${what} must be an object with a value type`);
  const { valueType, description, optional } = argument;
  requireDescription(what, description, refuse);
  if (optional !== undefined && typeof optional !== "boolean") throw refuse(`"optional" of ${what} must be true or false`);
  const problem = valueType === undefined ? "it needs a value type" : problemWith(valueType);
  if (problem) throw refuse(`${what}: ${problem}`);
  return {
    valueType: valueType as ValueType,
    ...(description !== undefined && { description: description as string }),
    ...(optional !== undefined && { optional }),
  };
}

/** An empty name would leave nothing to read in the Explorer. */
function requireName(what: string, name: unknown, refuse: Refuse): void {
  if (name !== undefined && (typeof name !== "string" || name.trim() === "")) throw refuse(`the name of ${what} must be a text`);
}

function requireDescription(what: string, description: unknown, refuse: Refuse): void {
  if (description !== undefined && typeof description !== "string") throw refuse(`the description of ${what} must be a text`);
}

/** What one of the ports is called in a text. */
export function singular(part: PortPart): string {
  return singulars[part];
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
  // On an output, it would look like a real measurement. A configuration field has its default beside the value type.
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
 * The inputs, outputs or calls that the types of an object and its own definition describe together. Types that
 * nobody has described are passed over. The first counts, and `onConflict` is told where two differ in more than their texts.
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
      } else if (!isSamePort(part, ports[name]!, port)) onConflict?.(name, first, source);
    }
  }
  return ports as NonNullable<Definition[Part]>;
}

/** The ports with every value type of a plugin replaced by what it is based on, at any depth. One that is not known is kept as it is. */
export function withStandardTypes(ports: unknown, findValueType: (name: string) => ValueType | undefined): unknown {
  const standard = (valueType: unknown): unknown => {
    if (typeof valueType === "string") {
      const base = findValueType(valueType);
      return base === undefined ? valueType : standard(base);
    }
    if (!isRecord(valueType)) return valueType;
    const { items, fields } = valueType;
    return { ...valueType, ...(items !== undefined && { items: standard(items) }), ...(isRecord(fields) && { fields: Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, standard(field)])) }) };
  };
  if (!isRecord(ports)) return ports;
  const replaced = Object.entries(ports).map(([name, port]) => {
    if (!isRecord(port)) return [name, port];
    const { valueType, arguments: described } = port;
    return [name, { ...port, ...(valueType !== undefined && { valueType: standard(valueType) }), ...(described !== undefined && { arguments: withStandardTypes(described, findValueType) }) }];
  });
  return Object.fromEntries(replaced);
}

/** Whether programs can use them in the same way. The names, descriptions and groups, and what is suggested for recording, can differ. */
export function isSamePort(part: PortPart, first: PortDefinition, second: PortDefinition): boolean {
  const comparable = (port: PortDefinition) => (part === "calls" ? expandedCall(port as CallDefinition) : expanded({ ...port, name: undefined, description: undefined, group: undefined, recording: undefined }));
  return Bun.deepEquals(comparable(first), comparable(second));
}

/** An argument is required both without `optional` and with `false`, and the access level can be written in two ways. */
function expandedCall({ name: _name, description: _description, group: _group, arguments: described = {}, result, accessLevel, forAdministrators, ...others }: CallDefinition): unknown {
  const known = Object.entries(described).map(([name, { description: _text, ...argument }]) => [name, { optional: false, ...(expanded(argument) as object) }]);
  return { ...others, level: levelOfCall({ accessLevel, forAdministrators }), arguments: Object.fromEntries(known), result: expanded(result, true) };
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

/**
 * The configuration fields of a definition. Each needs a value type. A default must fit the value type, and only a
 * text can be secret. The Core DB checks the form of values against these, and the owner judges the rest.
 */
function readConfigFields(fields: unknown, refuse: Refuse): Record<string, ConfigDefinition> {
  if (!isRecord(fields)) throw refuse(`"config" must be an object with a definition for each field`);
  return Object.fromEntries(
    Object.entries(fields).map(([name, field]) => {
      const what = `the configuration field "${name}"`;
      if (!isRecord(field)) throw refuse(`${what} must be an object`);
      const { valueType, default: fallback, name: called, description, secret } = field;
      requireName(what, called, refuse);
      requireDescription(what, description, refuse);
      if (valueType === undefined) throw refuse(`${what} needs a value type`);
      const problem = problemWith(valueType);
      if (problem) throw refuse(`${what}: ${problem}`);
      if (secret !== undefined && typeof secret !== "boolean") throw refuse(`"secret" of ${what} must be true or false`);
      if (secret === true && typeNameOf(valueType) !== "string@1") throw refuse(`${what}: only a text can be secret`);
      if (secret === true && fallback !== undefined) throw refuse(`${what} cannot have a default, since it is secret and everybody can read a description`);
      if (fallback !== undefined) {
        const wrongDefault = problemWithValue(valueType as ValueType, fallback);
        if (wrongDefault) throw refuse(`the default of ${what} ${wrongDefault}`);
      }
      return [
        name,
        {
          valueType: valueType as ValueType,
          ...(fallback !== undefined && { default: fallback }),
          ...(called !== undefined && { name: called as string }),
          ...(description !== undefined && { description: description as string }),
          ...(secret !== undefined && { secret }),
        },
      ];
    }),
  );
}

/** The name of a value type, which is the name itself or the `type` of its options. */
function typeNameOf(valueType: unknown): string | undefined {
  return typeof valueType === "string" ? valueType : isRecord(valueType) ? (valueType.type as string) : undefined;
}

