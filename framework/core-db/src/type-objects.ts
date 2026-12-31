import { applyPatch, F1Error, frameworkName, isRecord, isTypeName, prefixOf, type Definition, type LiveObject, type PlainRecord } from "@f1/protocol";
import { isSamePort, portParts, readDefinition, readIsSystem, readTypeNaming, readValueTypeDefinition, singular } from "./definitions.ts";

/** The type that an object under each of these prefixes must have. */
const typeOfTypes: Record<string, string> = { type: "type@1", "value-type": "value-type@1" };

/** The parts of a definition that describe something for each name. */
const describedParts = [...portParts, "config" as const];

/** Whether the ID is that of an object type or a value type, which any client may define. */
export function isTypeId(id: string): boolean {
  return Object.hasOwn(typeOfTypes, prefixOf(id));
}

/**
 * The parts of a type object after a client has defined the type. If it exists already, the plugin whose
 * name the type begins with can change it freely. Others can only add to it, since they may have an older or a newer version. What a
 * shared type, which begins with no plugin, and its ports are called, their descriptions, whether its objects are system objects, and how it is best recorded, are for everybody to improve, so the latest
 * of those count.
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
  const names = prefix === "type" ? readTypeNaming(id, data.definition) : undefined;
  const about = { ...(names && { names }), ...(prefix === "type" && readIsSystem(id, data.definition) && { isSystem: true }) };
  const definition: Definition = prefix === "type" ? { ...about, ...readDefinition(id, data.definition ?? {}) } : readValueTypeDefinition(id, data.definition);
  const typeObject = (text: string | undefined, defined: unknown): PlainRecord => {
    return { type: data.type, persist: true, definition: defined, ...(text !== undefined && { description: text }) };
  };

  // The types that F1 defines itself, such as `client@1`, follow the version of F1 that is running.
  const isOwnType = from === frameworkName || name.startsWith(`${from}.`);
  if (!existing || isOwnType) return typeObject(description, definition);
  requireSameMeaning(id, existing.definition ?? {}, definition);
  // What is there already counts, so that nobody can make the secret of somebody else's object readable.
  const merged = withAdditions(existing.definition ?? {}, definition);
  if (name.includes(".")) return typeObject(existing.description ?? description, merged);
  const { isSystem: _before, ...improved } = applyPatch(merged, withoutMeaningIn(definition)) as Definition;
  return typeObject(description ?? existing.description, { ...improved, ...about });
}

/** The definition with the ports and configuration fields that only the other one has. Those that both have are not mixed. */
function withAdditions(existing: Definition, sent: Definition): Definition {
  const parts = describedParts.filter((part) => sent[part] !== undefined);
  return { ...sent, ...existing, ...Object.fromEntries(parts.map((part) => [part, { ...sent[part], ...existing[part] }])) } as Definition;
}

/** Only what does not change the meaning: the names, the descriptions and what is suggested for recording, as a patch of a definition. */
function withoutMeaningIn(definition: Definition): PlainRecord {
  const withoutMeaning = ({ name, description, recording }: { name?: string; description?: string; recording?: boolean }) => ({
    ...(name !== undefined && { name }),
    ...(description !== undefined && { description }),
    ...(recording !== undefined && { recording }),
  });
  const parts = describedParts.filter((part) => definition[part] !== undefined);
  return Object.fromEntries(parts.map((part) => [part, Object.fromEntries(Object.entries(definition[part]!).map(([name, described]) => [name, withoutMeaning(described)]))]));
}

function requireSameMeaning(id: string, existing: Definition, sent: Definition): void {
  if (existing.valueType !== undefined && !Bun.deepEquals(existing.valueType, sent.valueType)) {
    throw new F1Error("conflict", `"${id}" already exists with another definition`);
  }
  for (const part of portParts) {
    for (const [name, definition] of Object.entries(sent[part] ?? {})) {
      const current = existing[part]?.[name];
      if (current && !isSamePort(part, current, definition)) {
        throw new F1Error("conflict", `"${id}" already exists, and describes the ${singular(part)} "${name}" differently`);
      }
    }
  }
}
