import { readdir, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize } from "node:path";
import { F1Error } from "@f1/sdk";
import { isAudio } from "./files.ts";

/** A folder of the computer that F1 runs on, as the folder picker shows it. */
export interface ListedFolder {
  /** Empty at the top of Windows, where the drives are. */
  readonly path: string;
  /** `null` at the top. */
  readonly parent: string | null;
  /** How many there are directly in it. */
  readonly audioFiles: number;
  readonly folders: readonly { readonly name: string; readonly path: string }[];
}

const isFolder = (path: string) => stat(path).then((found) => found.isDirectory(), () => false);
/** Folders of the system itself, which nobody has music in. */
const isHidden = (name: string) => name.startsWith(".") || name.startsWith("$") || name === "System Volume Information";

/** What is in a folder: the names of its folders, but none of its files. An empty path is the top, which is `/`, or the drives of Windows. */
export async function listFolders(given: string): Promise<ListedFolder> {
  const wanted = given.trim();
  const isWindows = process.platform === "win32";
  if (wanted === "" && isWindows) {
    const drives = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => `${letter}:\\`);
    const areThere = await Promise.all(drives.map(isFolder));
    return { path: "", parent: null, audioFiles: 0, folders: drives.filter((_, place) => areThere[place]).map((path) => ({ name: path, path })) };
  }
  const path = normalize(wanted === "" ? "/" : wanted);
  if (!isAbsolute(path)) throw new F1Error("invalid", "Write the whole path of the folder, such as D:\\Music or /music");
  const entries = await readdir(path, { withFileTypes: true }).catch(() => undefined);
  if (!entries) throw new F1Error("not-found", `The folder "${path}" cannot be read. It is not there, or F1 is not allowed to`);
  const shown = entries.filter(({ name }) => !isHidden(name));
  // A link can lead to a folder too.
  const areFolders = await Promise.all(shown.map((entry) => entry.isDirectory() || (entry.isSymbolicLink() && isFolder(join(path, entry.name)))));
  const above = dirname(path);
  return {
    path,
    parent: above !== path ? above : isWindows ? "" : null,
    audioFiles: shown.filter((entry) => entry.isFile() && isAudio(entry.name)).length,
    folders: shown
      .filter((_, place) => areFolders[place])
      .map(({ name }) => ({ name, path: join(path, name) }))
      .sort((first, second) => first.name.localeCompare(second.name, undefined, { numeric: true })),
  };
}
