import { expect, test } from "bun:test";
import type { TypeDefinition } from "@f1/sdk";
import { refusedAfterRelease, sharedTypesIn } from "@f1/test-hub";
import * as home from "@home/sdk";
import released from "./released-shared-types.json";

/**
 * `released-shared-types.json` has the types as homes have saved them. What is there is never changed: a type that has to mean something else
 * gets a new version, which is added to the file.
 */
const sharedTypes = sharedTypesIn(home);

test("a home that has saved the shared types of an earlier version accepts those of this one", async () => {
  expect(await refusedAfterRelease(released as TypeDefinition[], sharedTypes)).toEqual([]);
});

test("every shared type is among the released ones, and none of those has disappeared", () => {
  expect(sharedTypes.map(({ name }): string => name).sort()).toEqual(released.map(({ name }) => name).sort());
});
