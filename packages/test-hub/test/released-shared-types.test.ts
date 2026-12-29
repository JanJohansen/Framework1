import { expect, test } from "bun:test";
import * as sdk from "@f1/sdk";
import { refusedAfterRelease, sharedTypesIn } from "@f1/test-hub";
import released from "./released-shared-types.json";

/**
 * `released-shared-types.json` has the types of the SDK as homes have saved them. What is there is never changed: a type that has to mean something else
 * gets a new version, which is added to the file. An app has such a file for the types of its own SDK.
 */
const sharedTypes = sharedTypesIn(sdk);

test("a home that has saved the shared types of an earlier F1 accepts those of this one", async () => {
  expect(await refusedAfterRelease(released as sdk.TypeDefinition[], sharedTypes)).toEqual([]);
});

test("every shared type is among the released ones, so that a later change of it is noticed", () => {
  const names = released.map(({ name }) => name);
  expect(sharedTypes.map(({ name }) => name).filter((name) => !names.includes(name))).toEqual([]);
});

test("the SDK has only types that F1 has a meaning for itself, and nothing about homes", () => {
  expect(sharedTypes.map(({ name }) => name).sort()).toEqual(["agent-tools@2", "notification-source@1", "notification@1", "plugin-configuration@1"]);
});
