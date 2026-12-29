import { F1Error, linkType, type LiveObject } from "@f1/protocol";
import type { Client } from "./client.ts";

/** The tag that a user gives an object that AI agents are to leave alone, such as the freezer. Its value does not matter. */
export const protectedTag = "protected";

/** Whether a user has protected the object from AI agents. */
export function isProtected({ tags = {}, userTags = {} }: Pick<LiveObject, "tags" | "userTags">): boolean {
  return [...Object.keys(tags), ...Object.keys(userTags)].some((tag) => tag.toLowerCase() === protectedTag);
}

/**
 * The protected objects that a change of these objects could reach: they themselves, and those that links lead to from them, however many links that takes. An
 * agent could otherwise turn off the freezer by pressing a button in a flow. An object that does not exist leads nowhere.
 */
export async function protectedBehind(f1: Pick<Client, "get">, ids: readonly string[]): Promise<LiveObject[]> {
  const seen = new Set<string>();
  const found: LiveObject[] = [];
  let next = [...new Set(ids)];
  while (next.length > 0) {
    for (const id of next) seen.add(id);
    const reached = await Promise.all(
      next.map(async (id) => {
        const object = await read(f1, id);
        if (!object) return [];
        if (isProtected(object)) found.push(object);
        const links = await Promise.all(Object.keys(await f1.get({ type: linkType, tags: { links: id } })).map((link) => read(f1, link)));
        // A link that is disabled carries nothing.
        return links.flatMap((link) => (link?.from && link.to && idOf(link.from) === id && link.outputs.disabled?.value !== true ? [idOf(link.to)] : []));
      }),
    );
    next = [...new Set(reached.flat())].filter((id) => !seen.has(id));
  }
  return found;
}

const idOf = (address: string) => address.slice(0, address.indexOf(":"));

async function read(f1: Pick<Client, "get">, id: string): Promise<LiveObject | undefined> {
  try {
    return (await f1.get(id)) as LiveObject;
  } catch (error) {
    // Anything else, such as a lost connection, must not look as if nothing is protected.
    if (error instanceof F1Error && error.code === "not-found") return undefined;
    throw error;
  }
}
