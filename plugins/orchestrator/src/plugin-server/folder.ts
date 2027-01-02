import { existsSync, realpathSync, statSync } from "node:fs";
import { rmdir } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, parse, resolve } from "node:path";
import { F1Error } from "@f1/sdk";

/** A folder that an agent may be given, as it is written on the disk. A whole disk would let it read everything there. */
export function existingFolder(given: string): string {
  return onDisk(wholePath(given));
}

/** The same for one that need not be there yet, as long as the folder around it is. */
export function possibleFolder(given: string): string {
  const folder = wholePath(given);
  return existsSync(folder) ? onDisk(folder) : join(onDisk(dirname(folder)), basename(folder));
}

/** Removes a folder that F1 has made for an agent. What the agent has saved in it stays. */
export async function removeIfEmpty(folder: string): Promise<void> {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      return await rmdir(folder);
    } catch (error) {
      // The program of the agent can be in it for a moment more, which Windows does not allow.
      if (!["EBUSY", "EPERM", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "")) return;
      await Bun.sleep(100);
    }
  }
}

function wholePath(given: string): string {
  const folder = resolve(given.trim());
  if (!isAbsolute(given.trim())) throw new F1Error("invalid", "Give the whole path of the folder");
  if (folder === parse(folder).root) throw new F1Error("invalid", "An agent cannot have a whole disk");
  return folder;
}

function onDisk(folder: string): string {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new F1Error("not-found", `There is no folder ${folder}`);
  return realpathSync.native(folder);
}
