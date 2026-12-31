import { renameSync, rmSync } from "node:fs";
import { F1Error } from "@f1/protocol";
import type { CopyAnswer, CopyQuestion } from "./copy-thread.ts";
import { hasPluginFiles } from "./plugin-files.ts";

/** The two files that everything is saved in: `framework1` has everything but history. */
export type SavedPart = "framework1" | "history";

/** Copies an SQLite file while others read and write it, as it is at one moment. `to` must not exist, and is there only if all of it could be copied. With `pluginFiles`, which is the folder with the files of the plugins, those that belong in a backup are in the copy too. */
export async function copyDatabase(from: string, to: string, pluginFiles?: string): Promise<void> {
  const answer = await ask({ op: "copy", from, to, pluginFiles });
  if ("error" in answer) throw new F1Error("failed", `It could not be copied: ${answer.error}`);
}

/** Which part of what F1 has saved a file has in it. Fails with an `F1Error` for a file that is damaged or is something else. */
export async function partIn(file: string): Promise<SavedPart> {
  const answer = await ask({ op: "part", file });
  if ("error" in answer) throw new F1Error("invalid", `The file is not a backup, or is damaged: ${answer.error}`);
  if (answer.data === undefined) throw new F1Error("invalid", "The file is not a backup from Framework1");
  return answer.data;
}

/**
 * Puts a copy in the place of a file that nobody has open, and `copy` is then gone. Both must be on the same disk. It happens in one step, so there is always either the
 * old or the new. Fails without changing anything when somebody still has the old one open.
 */
export function replaceSaved(file: string, copy: string): void {
  // They belong to the old file, and SQLite would otherwise put what is in them into the new one.
  for (const ending of ["-wal", "-shm"]) rmSync(file + ending, { force: true });
  renameSync(copy, file);
}

/** Writes the files of the plugins back when the file has come from a backup with them. Does nothing at any other start. Nobody may have the file open. */
export async function restorePluginFiles(file: string, folder: string): Promise<void> {
  if (!hasPluginFiles(file)) return;
  const answer = await ask({ op: "write-files", file, folder });
  if ("error" in answer) throw new F1Error("failed", `The files of the plugins could not be put back: ${answer.error}`);
}

/** On a thread that is made for it, since it takes seconds with a large file. */
function ask(question: CopyQuestion): Promise<CopyAnswer> {
  const { promise, resolve } = Promise.withResolvers<CopyAnswer>();
  const worker = new Worker(new URL("./copy-thread.ts", import.meta.url).href);
  worker.onmessage = ({ data }: MessageEvent<CopyAnswer>) => resolve(data);
  worker.onerror = ({ message }) => resolve({ error: message });
  worker.postMessage(question);
  return promise.finally(() => worker.terminate());
}
