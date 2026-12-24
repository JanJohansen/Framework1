import type { Definition, ConfigDefinition } from "./definitions.ts";
import type { LiveObject } from "./objects.ts";

/**
 * The configuration fields that the types of an object and its own definition describe together, in the same way as its ports.
 * The Core DB checks values against them, and the Explorer shows them as controls. Where two describe a field differently, the first
 * counts, and `onConflict` is told. A field is secret when any of them says so, since the others would otherwise make it public.
 */
export function describedConfig(
  { type, definition }: Pick<LiveObject, "type" | "definition">,
  findType: (name: string) => Definition | undefined,
  onConflict?: (field: string, first: string, second: string) => void,
): Record<string, ConfigDefinition> {
  const fields: Record<string, ConfigDefinition> = {};
  const sources = new Map<string, string>();
  const definitions = type.map((name) => ({ source: `"${name}"`, definition: findType(name) }));
  for (const { source, definition: described } of [...definitions, { source: "its own definition", definition }]) {
    for (const [name, field] of Object.entries<ConfigDefinition>(described?.config ?? {})) {
      const first = sources.get(name);
      if (first === undefined) {
        sources.set(name, source);
        fields[name] = field;
        continue;
      }
      if (JSON.stringify(fields[name]) !== JSON.stringify(field)) onConflict?.(name, first, source);
      if (field.secret) fields[name] = { ...fields[name]!, secret: true };
    }
  }
  return fields;
}
