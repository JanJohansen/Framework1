import { realpathSync, statSync } from "node:fs";
import { isAbsolute, parse, resolve } from "node:path";
import { F1Error } from "@f1/sdk";

/** A folder that an agent may be given, as it is written on the disk. A whole disk would let it read everything there. */
export function existingFolder(given: string): string {
  const folder = resolve(given.trim());
  if (!isAbsolute(given.trim())) throw new F1Error("invalid", "Give the whole path of the folder");
  if (folder === parse(folder).root) throw new F1Error("invalid", "An agent cannot have a whole disk");
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new F1Error("not-found", `There is no folder ${folder}`);
  return realpathSync.native(folder);
}
