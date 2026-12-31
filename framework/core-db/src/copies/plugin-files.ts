/**
 * The files of plugins that belong in a backup. A plugin puts them in the folder `backed-up` in its own folder. In a copy they are in a table of their own, and when F1 starts with a
 * file that has the table, they are written back to where they were.
 */
import { Database } from "bun:sqlite";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const table = "plugin_files";
export const backedUpFolder = "backed-up";

const hasTable = (database: Database) => database.query("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(table) !== null;

/** Puts the files of all plugins in a copy. `folder` has one folder for each plugin. */
export function addPluginFiles(copy: string, folder: string): void {
  const database = new Database(copy, { readwrite: true, create: false });
  try {
    // They are from a backup and have not been written back yet, so those in the folder are not the ones that belong to this copy.
    if (hasTable(database)) return;
    database.run(`CREATE TABLE ${table} (path TEXT PRIMARY KEY, content BLOB NOT NULL) STRICT`);
    const add = database.query(`INSERT INTO ${table} VALUES (?, ?)`);
    for (const plugin of existsSync(folder) ? readdirSync(folder) : []) {
      const start = join(folder, plugin, backedUpFolder);
      if (!existsSync(start)) continue;
      for (const entry of readdirSync(start, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const path = join(entry.parentPath, entry.name);
        let content: Buffer;
        try {
          content = readFileSync(path);
        } catch (error) {
          // The plugin removes files while F1 copies them.
          if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
          throw error;
        }
        add.run([plugin, path.slice(join(folder, plugin).length + 1).replaceAll("\\", "/")].join("/"), content);
      }
    }
  } finally {
    database.close();
  }
}

/** Whether a file from a backup has files of plugins that have not been written back. */
export function hasPluginFiles(file: string): boolean {
  if (!existsSync(file)) return false;
  const database = new Database(file, { readwrite: true, create: false });
  try {
    return hasTable(database);
  } finally {
    database.close();
  }
}

/**
 * Writes the files back, in place of those that are there. They are first written beside the old ones, and the table is deleted at the end, so everything is done again if F1 is
 * stopped in the middle.
 */
export function writePluginFiles(file: string, folder: string): void {
  const database = new Database(file, { readwrite: true, create: false });
  try {
    const paths = checkedPaths(database);
    const content = database.query<{ content: Uint8Array }, [string]>(`SELECT content FROM ${table} WHERE path = ?`);
    const plugins = new Set([...(existsSync(folder) ? readdirSync(folder) : []).filter((plugin) => existsSync(join(folder, plugin, backedUpFolder))), ...paths.map((path) => path.split("/")[0]!)]);
    const next = (plugin: string) => join(folder, plugin, `${backedUpFolder}.new`);
    for (const plugin of plugins) {
      rmSync(next(plugin), { recursive: true, force: true });
      mkdirSync(next(plugin), { recursive: true });
    }
    for (const path of paths) {
      const [plugin, , ...rest] = path.split("/");
      const to = join(next(plugin!), ...rest);
      mkdirSync(dirname(to), { recursive: true });
      writeFileSync(to, content.get(path)!.content);
      const written = openSync(to, "r+");
      fsyncSync(written);
      closeSync(written);
    }
    for (const plugin of plugins) {
      rmSync(join(folder, plugin, backedUpFolder), { recursive: true, force: true });
      renameSync(next(plugin), join(folder, plugin, backedUpFolder));
    }
    database.run(`DROP TABLE ${table}`);
    // Otherwise the file stays as large as it was.
    database.run("VACUUM");
  } finally {
    database.close();
  }
}

/** The paths of the files in a copy, or none. Fails if one of them is not in the folder of a plugin. */
export function checkedPaths(database: Database): string[] {
  if (!hasTable(database)) return [];
  const paths = database.query<{ path: string }, []>(`SELECT path FROM ${table}`).all().map(({ path }) => path);
  for (const path of paths) if (!isInside(path)) throw new Error(`"${path}" is not a file of a plugin`);
  return paths;
}

/** A backup can come from anywhere, and must not write outside the folders of the plugins. */
function isInside(path: string): boolean {
  const steps = path.split("/");
  return steps.length >= 3 && steps[1] === backedUpFolder && steps.every((step) => step !== "" && step !== "." && step !== ".." && !/[\\:\0]/.test(step));
}
