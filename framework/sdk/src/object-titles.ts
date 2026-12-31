import type { ObjectSummary } from "@f1/protocol";

/** What the SDK calls a browser until an administrator gives it a name, such as `browser-2216`, see `client-settings.ts`. */
const browserId = /^client\/browser-/;

/**
 * What a list calls an object: its name, or else its ID. A browser that nobody has given a name is called what it says about itself, such as "Windows, Edge", since the name that it has made up
 * says nothing. Every page uses it, so that the same browser is called the same everywhere.
 */
export function titleOfObject({ id, name, description }: Pick<ObjectSummary, "id" | "name" | "description">): string {
  return name ?? (browserId.test(id) && description ? description : id);
}
