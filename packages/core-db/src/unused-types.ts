import { frameworkName, isRecord, prefixOf, type LiveObject } from "@f1/protocol";
import { isTypeId } from "./type-objects.ts";

/**
 * The IDs of the types that begin with the name of the client and that nothing uses: no object has them, and no type that stays
 * mentions them. `isKept` says which stay in any case, such as those that the client has sent since F1 was started.
 */
export function unusedTypesOf(client: string, objects: ReadonlyMap<string, LiveObject>, isKept: (id: string) => boolean): string[] {
  const unused = new Set([...objects.keys()].filter((id) => isTypeId(id) && nameOf(id).startsWith(`${client}.`) && !isKept(id)));
  if (client === frameworkName || unused.size === 0) return [];
  let before: number;
  do {
    before = unused.size;
    // A type that stays can use one that would otherwise go, so this is done again until nothing changes.
    for (const object of objects.values()) {
      if (unused.has(object.id)) continue;
      for (const id of typesUsedBy(object)) unused.delete(id);
    }
  } while (unused.size < before);
  return [...unused];
}

/** The IDs of the types that an object has, and of the value types that its definition mentions at any depth. */
function typesUsedBy({ type, definition }: LiveObject): string[] {
  const names: string[] = [];
  const collect = (part: unknown) => {
    if (typeof part === "string") names.push(part);
    else if (Array.isArray(part)) part.forEach(collect);
    else if (isRecord(part)) Object.values(part).forEach(collect);
  };
  collect(definition);
  return [...type.map((name) => `type/${name}`), ...names.map((name) => `value-type/${name}`)];
}

function nameOf(id: string): string {
  return id.slice(prefixOf(id).length + 1);
}
