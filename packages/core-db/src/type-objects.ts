import { applyPatch, F1Error, frameworkName, isRecord, isTypeName, prefixOf, type Definition, type LiveObject, type PlainRecord } from "@f1/protocol";
import { isSamePort, portParts, readDefinition, readValueTypeDefinition, singular } from "./definitions.ts";

/** The type that an object under each of these prefixes must have. */
const typeOfTypes: Record<string, string> = { type: "type@1", "value-type": "value-type@1" };

/** Whether the ID is that of an object type or a value type, which any client may define. */
export function isTypeId(id: string): boolean {
  return Object.hasOwn(typeOfTypes, prefixOf(id));
}

/**
 * The parts of a type object after a client has defined the type. If it exists already, the plugin whose
 * name the type begins with can change it freely. Others can only add ports and change names and descriptions,
 * since they may have an older or a newer version of a shared type. The texts are for people, so the latest count.
 */
export function readTypeObject(id: string, data: unknown, from: string, existing: LiveObject | undefined): PlainRecord {
  const prefix = prefixOf(id);
  const name = id.slice(prefix.length + 1);
  const invalid = (problem: string) => new F1Error("invalid", problem);
  if (!isTypeName(name)) throw invalid(`"${name}" is not the name of a type. It looks like "lamp@1" or "hue.lamp@1"`);
  if (!isRecord(data) || !Bun.deepEquals(data.type, [typeOfTypes[prefix]])) {
    throw invalid(`"${id}" must have exactly the type "${typeOfTypes[prefix]}"`);
  }
  const { description } = data;
  if (description !== undefined && typeof description !== "string") throw invalid(`"description" of "${id}" must be a text`);
  const definition = prefix === "type" ? readDefinition(id, data.definition ?? {}) : readValueTypeDefinition(id, data.definition);
  const typeObject = (text: string | undefined, defined: unknown): PlainRecord => {
    return { type: data.type, persist: true, definition: defined, ...(text !== undefined && { description: text }) };
  };

  // The types that F1 defines itself, such as `client@1`, follow the version of F1 that is running.
  const isOwnType = from === frameworkName || name.startsWith(`${from}.`);
  if (!existing || isOwnType) return typeObject(description, definition);
  requireSameMeaning(id, existing.definition ?? {}, definition);
  return typeObject(description ?? existing.description, applyPatch(existing.definition, definition));
}

/** The port as programs see it, without its name and description. */
function withoutTexts<Port extends { name?: string; description?: string }>({ name, description, ...meaning }: Port): Port {
  return meaning as Port;
}

function requireSameMeaning(id: string, existing: Definition, sent: Definition): void {
  if (existing.valueType !== undefined && !Bun.deepEquals(existing.valueType, sent.valueType)) {
    throw new F1Error("conflict", `"${id}" already exists with another definition`);
  }
  for (const part of portParts) {
    for (const [name, definition] of Object.entries(sent[part] ?? {})) {
      const current = existing[part]?.[name];
      if (current && !isSamePort(part, withoutTexts(current), withoutTexts(definition))) {
        throw new F1Error("conflict", `"${id}" already exists, and describes the ${singular(part)} "${name}" differently`);
      }
    }
  }
}
