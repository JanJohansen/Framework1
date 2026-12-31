import type { Client, LiveObject } from "@f1/sdk";

/** An ID that people can read, such as `voice/anna` for "Anna", and `voice/anna-2` when there is one already. `isTaken` is asked with the ID without the name of the plugin. */
export function idFrom(what: string, name: string, isTaken: (id: string) => boolean): string {
  const spelled = name.toLowerCase().replaceAll("æ", "ae").replaceAll("ø", "oe").replaceAll("å", "aa").normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  const start = `${what}/${spelled || what}`;
  let id = start;
  for (let number = 2; isTaken(id); number++) id = `${start}-${number}`;
  return id;
}

/** The objects of a type that the plugin has from the last time, by their IDs without the name of the plugin. Several names are for a type that was called something else before. */
export async function savedObjects(f1: Client, ...typeNames: string[]): Promise<Map<string, LiveObject>> {
  const found = await Promise.all(typeNames.map((type) => f1.get({ owner: f1.name, type })));
  const ids = [...new Set(found.flatMap((objects) => Object.keys(objects)))];
  const objects = await Promise.all(ids.map((id) => f1.get(id) as Promise<LiveObject>));
  return new Map(objects.map((object) => [object.id.slice(f1.name.length + 1), object]));
}
