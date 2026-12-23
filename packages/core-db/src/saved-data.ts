import { Database } from "bun:sqlite";
import type { LiveObject } from "@f1/protocol";

/**
 * What survives a restart, in a SQLite file: the persistent objects, and the private data that F1 keeps
 * for itself. `openSavedData` opens the file, or makes it. Everything is on the disk when a function that
 * writes returns. Several programs can have the same file open.
 */
export interface SavedData {
  /** All saved objects, to be read once at the start. */
  objects(): LiveObject[];
  saveObject(object: LiveObject): void;
  removeObject(id: string): void;
  /** Always read from the file, since another program may have written it. */
  getPrivate(name: string): unknown;
  /** `null` removes it. */
  savePrivate(name: string, data: unknown): void;
  close(): void;
}

/** Without a file, everything is kept in memory and is gone afterwards. */
export function openSavedData(file = ":memory:"): SavedData {
  const database = new Database(file);
  // The other program may be writing.
  database.run("PRAGMA busy_timeout = 5000");
  // Faster, and nobody who reads has to wait for one who writes.
  database.run("PRAGMA journal_mode = WAL");
  // An approval must not be lost in a power failure after the client has been told.
  database.run("PRAGMA synchronous = FULL");
  database.run("CREATE TABLE IF NOT EXISTS objects (id TEXT PRIMARY KEY, data TEXT NOT NULL)");
  database.run("CREATE TABLE IF NOT EXISTS private (name TEXT PRIMARY KEY, data TEXT NOT NULL)");

  const readObjects = database.query<{ data: string }, []>("SELECT data FROM objects");
  const writeObject = database.query("INSERT OR REPLACE INTO objects (id, data) VALUES (?, ?)");
  const deleteObject = database.query("DELETE FROM objects WHERE id = ?");
  const readPrivate = database.query<{ data: string }, [string]>("SELECT data FROM private WHERE name = ?");
  const writePrivate = database.query("INSERT OR REPLACE INTO private (name, data) VALUES (?, ?)");
  const deletePrivate = database.query("DELETE FROM private WHERE name = ?");

  return {
    objects: () => readObjects.all().map(({ data }) => JSON.parse(data)),
    saveObject(object) {
      writeObject.run(object.id, JSON.stringify(object));
    },
    removeObject(id) {
      deleteObject.run(id);
    },
    getPrivate(name) {
      const row = readPrivate.get(name);
      return row ? JSON.parse(row.data) : undefined;
    },
    savePrivate(name, data) {
      if (data === null) deletePrivate.run(name);
      else writePrivate.run(name, JSON.stringify(data));
    },
    close: () => database.close(),
  };
}
