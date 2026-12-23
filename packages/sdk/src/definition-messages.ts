import type { Definition, OutputDefinition, ValueType } from "@f1/protocol";
import type { ObjectDefinition, TypeReference, ValueTypeDefinition, ValueTypeReference } from "./define.ts";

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
    if ("name" in reference) return valueTypeName(reference);
    if (reference.type === "list@1") return { ...reference, items: valueTypeOf(reference.items) };
    if (reference.type === "record@1") {
      const fields = Object.entries(reference.fields).map(([name, field]) => [name, valueTypeOf(field)]);
      return { ...reference, fields: Object.fromEntries(fields) };
    }
    return { ...reference };
  }

  function definition({ outputs }: ObjectDefinition): Definition {
    if (!outputs) return {};
    const described = Object.entries(outputs).map(([name, output]): [string, OutputDefinition] => {
      return [name, { ...output, valueType: output.valueType && valueTypeOf(output.valueType) }];
    });
    return { outputs: Object.fromEntries(described) };
  }

  return {
    definition,
    sendAgain() {
      for (const [address, text] of sent) send(address, JSON.parse(text));
    },
    typeNames(types) {
      return types.map((type) => {
        if (typeof type === "string") return type;
        const { name, description } = type;
        sendOnce(`type/${name}`, { type: ["type@1"], description, definition: definition(type) });
        return name;
      });
    },
  };
}
