import { F1Error } from "@f1/sdk";

/** Writes an error in something that nobody waits for. That there is no connection is known already, such as when F1 stops. */
export function report(error: unknown) {
  if (error instanceof F1Error && ["offline", "result-unknown"].includes(error.code)) return;
  console.error("Flow plugin:", error instanceof Error ? error.message : error);
}
