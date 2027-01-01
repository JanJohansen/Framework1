import { F1Error } from "@f1/protocol";

/** A change is refused, since the disk that it would be saved on is full. The client that asked for it gets the text. */
export class DiskFullError extends F1Error {
  constructor() {
    super("failed", "The disk is full, so the change was not saved");
  }
}

/** Whether something failed because the disk is full, as SQLite, the file system or F1 itself says it. */
export function isDiskFull(error: unknown): boolean {
  if (error instanceof DiskFullError) return true;
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  return code === "ENOSPC" || code === "SQLITE_FULL";
}
