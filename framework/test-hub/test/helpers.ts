import { expect } from "bun:test";
import { F1Error, type Client, type ErrorCode } from "@f1/sdk";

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

/**
 * Waits until the hub has handled everything these clients have sent, and the last one has received
 * what came of it. Messages on one connection arrive in order, so an answer means that all before it
 * have arrived.
 */
export async function settle(...clients: Client[]): Promise<void> {
  for (const client of clients) await client.get("nobody/nothing").catch(() => {});
}

/** Waits for something that no answer tells about, such as a new connection. The time limit of the test ends it if it never happens. */
export async function until(condition: () => unknown): Promise<void> {
  while (!(await condition())) await Bun.sleep(1);
}
