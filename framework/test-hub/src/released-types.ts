import type { TypeDefinition } from "@f1/sdk";
import { startTestHub } from "./index.ts";

/** Which of the things that a package exports are shared types: they have a version, and begin with no plugin. */
export function sharedTypesIn(exported: object): TypeDefinition[] {
  const isType = (value: unknown): value is TypeDefinition =>
    typeof value === "object" && value !== null && "name" in value && typeof value.name === "string" && value.name.includes("@") && !("valueType" in value);
  return (Object.values(exported) as unknown[]).filter(isType).filter(({ name }) => !name.includes("."));
}

/**
 * What F1 says against the types of today when it has saved those that have been released, as when a home is updated. It is nothing when all is well. F1 saves the shared
 * types, and refuses one that is described in another way than what is saved. Every other test begins without anything saved, so only this notices it.
 */
export async function refusedAfterRelease(released: readonly TypeDefinition[], today: readonly TypeDefinition[]): Promise<string[]> {
  const hub = await startTestHub();
  try {
    const refused: string[] = [];
    // One after the other, as when F1 is updated.
    for (const [client, types] of [["earlier", released], ["later", today]] as const) {
      const f1 = await hub.connect(client);
      f1.onError(({ message }) => refused.push(message));
      for (const [index, type] of types.entries()) f1.announce(`object-${index}`, { type: [type] });
      // The answer comes when everything before it has been handled.
      await f1.get("nobody/nothing").catch(() => {});
    }
    return refused;
  } finally {
    await hub.stop();
  }
}
