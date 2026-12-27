import { expect, test } from "bun:test";
import * as sdk from "@f1/sdk";
import { startTestHub } from "@f1/test-hub";
import { settle } from "./helpers.ts";
import released from "./released-shared-types.json";

/**
 * F1 saves the shared types, and refuses one that is described in another way than what is saved. Every other test begins without anything saved, so only this
 * one notices it. `released-shared-types.json` has the types as homes have saved them. What is there is never changed: a type that has to mean something else
 * gets a new version, which is added to the file.
 */
const isType = (value: unknown): value is sdk.TypeDefinition =>
  typeof value === "object" && value !== null && "name" in value && typeof value.name === "string" && value.name.includes("@") && !("valueType" in value);
const sharedTypes = (Object.values(sdk) as unknown[]).filter(isType).filter(({ name }) => !name.includes("."));

test("a home that has saved the shared types of an earlier F1 accepts those of this one", async () => {
  const hub = await startTestHub();
  try {
    const refused: string[] = [];
    // One after the other, as when F1 is updated.
    for (const [client, types] of [["earlier", released as sdk.TypeDefinition[]], ["later", sharedTypes]] as const) {
      const f1 = await hub.connect(client);
      f1.onError(({ message }) => refused.push(message));
      for (const [index, type] of types.entries()) f1.announce(`object-${index}`, { type: [type] });
      await settle(f1);
    }
    expect(refused).toEqual([]);
  } finally {
    await hub.stop();
  }
});

test("every shared type is among the released ones, so that a later change of it is noticed", () => {
  const names = released.map(({ name }) => name);
  expect(sharedTypes.map(({ name }) => name).filter((name) => !names.includes(name))).toEqual([]);
});
