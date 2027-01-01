import type { CallDefinition as SentCall, ConfigDefinition, Definition, InputDefinition, OutputDefinition, ValueType } from "@f1/protocol";
import type { CallDefinition, ObjectDefinition, TypeReference, ValueTypeDefinition, ValueTypeReference } from "./define.ts";

/**
 * Turns what an author writes about types into what the protocol has: names instead of definitions. The
 * definitions themselves are sent as objects of their own the first time they are used, and always before
 * the object that uses them.
 */
export interface DefinitionMessages {
  typeNames(types: readonly TypeReference[]): string[];
  definition(definition: ObjectDefinition): Definition;
  /** For a hub that may not know them, since it may have been restarted. */
  sendAgain(): void;
}

/** `send` is called with the address and the data of each type that F1 has not got yet. */
export function createDefinitionMessages(send: (address: string, data: object) => void): DefinitionMessages {
  /** What was sent for each address. A changed definition with the same name is sent again. */
  const sent = new Map<string, string>();

  function sendOnce(address: string, data: object) {
    const text = JSON.stringify(data);
    if (sent.get(address) === text) return;
    sent.set(address, text);
    send(address, data);
  }

  function valueTypeName({ name, description, valueType }: ValueTypeDefinition): string {
    const definition = { valueType: valueTypeOf(valueType) };
    sendOnce(`value-type/${name}`, { type: ["value-type@1"], description, definition });
    return name;
  }

  function valueTypeOf(reference: ValueTypeReference): ValueType {
    if (typeof reference === "string") return reference;
    if (!("type" in reference)) return valueTypeName(reference);
    if (reference.type === "list@1") return { ...reference, items: valueTypeOf(reference.items) };
    if (reference.type === "record@1") {
      const fields = Object.entries(reference.fields).map(([name, field]) => [name, valueTypeOf(field)]);
      return { ...reference, fields: Object.fromEntries(fields) };
    }
    return { ...reference };
  }

  function definition({ inputs, outputs, calls, config }: ObjectDefinition): Definition {
    return {
      ...(inputs && { inputs: portsOf(inputs) as Record<string, InputDefinition> }),
      ...(outputs && { outputs: portsOf(outputs) as Record<string, OutputDefinition> }),
      ...(calls && { calls: Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, callOf(call)])) }),
      ...(config && { config: portsOf(config) as Record<string, ConfigDefinition> }),
    };
  }

  function callOf({ arguments: described, result, ...others }: CallDefinition): SentCall {
    return {
      ...others,
      ...(described && { arguments: portsOf(described) as SentCall["arguments"] }),
      ...(result !== undefined && { result: valueTypeOf(result) }),
    };
  }

  /** Works for arguments and configuration fields too, since they have their value type in the same place. */
  function portsOf(ports: Readonly<Record<string, { valueType?: ValueTypeReference }>>): object {
    const described = Object.entries(ports).map(([name, port]) => [name, { ...port, valueType: port.valueType && valueTypeOf(port.valueType) }]);
    return Object.fromEntries(described);
  }

  return {
    definition,
    sendAgain() {
      for (const [address, text] of sent) send(address, JSON.parse(text));
    },
    typeNames(types) {
      return types.map((type) => {
        if (typeof type === "string") return type;
        const { name, names, isSystem, description } = type;
        sendOnce(`type/${name}`, { type: ["type@1"], description, definition: { ...(names && { names }), ...(isSystem && { isSystem }), ...definition(type) } });
        return name;
      });
    },
  };
}
