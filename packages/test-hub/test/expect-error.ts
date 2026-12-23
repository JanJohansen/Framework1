import { expect } from "bun:test";
import { F1Error, type ErrorCode } from "@f1/sdk";

/** Waits for the promise to fail with this code, and returns the text of the error. */
export async function expectError(promise: Promise<unknown>, code: ErrorCode): Promise<string> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(F1Error);
  expect((error as F1Error).code).toBe(code);
  return (error as F1Error).message;
}
