/** The thread for one piece of work with a large SQLite file, started by `copyDatabase` and `partIn`. It answers once and is then ended. */
import { Database } from "bun:sqlite";
import { closeSync, fsyncSync, openSync, rmSync } from "node:fs";
import type { SavedPart } from "./copies.ts";

declare const self: Worker;

export type CopyQuestion = { op: "copy"; from: string; to: string } | { op: "part"; file: string };
export type CopyAnswer = { data?: SavedPart } | { error: string };

self.onmessage = ({ data: asked }: MessageEvent<CopyQuestion>) => {
  try {
    self.postMessage({ data: asked.op === "copy" ? copy(asked.from, asked.to) : partOf(asked.file) } satisfies CopyAnswer);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies CopyAnswer);
  }
};

function copy(from: string, to: string): undefined {
  const database = new Database(from, { readonly: true });
  try {
    database.run("PRAGMA busy_timeout = 5000");
    database.query("VACUUM INTO ?").run(to);
  } catch (error) {
    rmSync(to, { force: true });
    throw error;
  } finally {
    database.close();
  }
  // SQLite does not wait for the disk here, and a power failure could otherwise damage a copy that seemed finished.
  const file = openSync(to, "r+");
  fsyncSync(file);
  closeSync(file);
}

/** The tables that have been in each part since the first version of F1. Others are made when the file is opened. */
const tables: Record<SavedPart, readonly string[]> = { framework1: ["objects", "private"], history: ["series", "entries"] };

/** Fails if the file is damaged. `undefined` if it is whole, but is not from F1. */
function partOf(file: string): SavedPart | undefined {
  // Not only for reading, since a file that was copied while F1 used it can need to be put in order first.
  const database = new Database(file, { readwrite: true, create: false });
  try {
    const { quick_check: found } = database.query<{ quick_check: string }, []>("PRAGMA quick_check(1)").get()!;
    if (found !== "ok") throw new Error(found);
    const names = new Set(database.query<{ name: string }, []>("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map(({ name }) => name));
    return (Object.keys(tables) as SavedPart[]).find((part) => tables[part].every((table) => names.has(table)));
  } finally {
    database.close();
  }
}
