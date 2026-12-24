import { Database } from "bun:sqlite";
import type { LiveObject, PlainRecord } from "@f1/protocol";

/**
 * What survives a restart, in a SQLite file: the persistent objects, and the private data that F1 keeps
 * for itself. `openSavedData` opens the file, or makes it. Everything is on the disk when a function that
 * writes returns. Several programs can have the same file open.
 */
/** What is kept for the configuration of an object: the real values, and the names of the fields that are secret. Only the Core DB ever sends the real values, and only to the owner. */
export interface StoredConfiguration {
  readonly values: PlainRecord;
  readonly secrets: string[];
}

export interface SavedData {
  /** All saved objects, to be read once at the start. */
  objects(): LiveObject[];
  saveObject(object: LiveObject): void;
  removeObject(id: string): void;
  /** The configuration that users have set, for every object, persistent or not. */
  configs(): Record<string, StoredConfiguration>;
  /** `null` removes the configuration of the object. */
  saveConfig(id: string, config: StoredConfiguration | null): void;
  /** The user tags that administrators have given, for every object, persistent or not. */
  userTags(): Record<string, Record<string, string[]>>;
  /** `null` removes the user tags of the object. */
  saveUserTags(id: string, tags: Record<string, string[]> | null): void;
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
  database.run("CREATE TABLE IF NOT EXISTS configs (id TEXT PRIMARY KEY, data TEXT NOT NULL)");
  database.run("CREATE TABLE IF NOT EXISTS user_tags (id TEXT PRIMARY KEY, data TEXT NOT NULL)");

  const readObjects = database.query<{ data: string }, []>("SELECT data FROM objects");
  const writeObject = database.query("INSERT OR REPLACE INTO objects (id, data) VALUES (?, ?)");
  const deleteObject = database.query("DELETE FROM objects WHERE id = ?");
  const readConfigs = database.query<{ id: string; data: string }, []>("SELECT id, data FROM configs");
  const writeConfig = database.query("INSERT OR REPLACE INTO configs (id, data) VALUES (?, ?)");
  const deleteConfig = database.query("DELETE FROM configs WHERE id = ?");
  const readUserTags = database.query<{ id: string; data: string }, []>("SELECT id, data FROM user_tags");
  const writeUserTags = database.query("INSERT OR REPLACE INTO user_tags (id, data) VALUES (?, ?)");
  const deleteUserTags = database.query("DELETE FROM user_tags WHERE id = ?");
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
    configs() {
      return Object.fromEntries(readConfigs.all().map(({ id, data }) => [id, JSON.parse(data) as StoredConfiguration]));
    },
    saveConfig(id, config) {
      if (config === null) deleteConfig.run(id);
      else writeConfig.run(id, JSON.stringify(config));
    },
    userTags() {
      return Object.fromEntries(readUserTags.all().map(({ id, data }) => [id, JSON.parse(data)]));
    },
    saveUserTags(id, tags) {
      if (tags === null) deleteUserTags.run(id);
      else writeUserTags.run(id, JSON.stringify(tags));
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
