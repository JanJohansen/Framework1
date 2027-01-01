import { isDiskFull } from "@f1/core-db";

/** For what fails while nobody waits for it, as in `.catch(logProblem)`. That the disk is full is not repeated for each change, since `f1/disk` says it once. */
export function logProblem(error: unknown): void {
  if (!isDiskFull(error)) console.error(error);
}
