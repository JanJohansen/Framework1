import { Database } from "bun:sqlite";
import type { LiveObject, PlainRecord } from "@f1/protocol";

/** What is kept for the configuration of an object: the real values, and the names of the fields that are secret. Only the Core DB ever sends the real values, and only to the owner. */
export interface StoredConfiguration {
  readonly values: PlainRecord;
  readonly secrets: string[];
}

/** Something that administrators have decided about objects, by the ID of the object. It is kept for every object, persistent or not. */
export interface KeptParts<Part> {
  all(): Map<string, Part>;
  /** `undefined` removes what is kept for the object. */
  save(id: string, part: Part | undefined): void;
}

/**
 * What survives a restart, in a SQLite file: the persistent objects, what administrators have decided about any object, and the private
 * data that F1 keeps for itself. `openSavedData` opens the file, or makes it. Everything is on the disk when a function that writes
 * returns. Several programs can have the same file open.
 */
export interface SavedData {
  /** All saved objects, to be read once at the start. */
  objects(): LiveObject[];
  saveObject(object: LiveObject): void;
  /** All of them or none. Costs the disk about as much as one. */
  saveObjects(objects: readonly LiveObject[]): void;
  removeObject(id: string): void;
  readonly configs: KeptParts<StoredConfiguration>;
  readonly userTags: KeptParts<Record<string, string[]>>;
  /** Which policy has been chosen for `all` or for a port, or `off`. */
  readonly recordings: KeptParts<Record<string, string>>;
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

  // An object keeps its place when it is saved again, so they are read in the order in which they first came.
  const readObjects = database.query<{ data: string }, []>("SELECT data FROM objects ORDER BY rowid");
  const writeObject = database.query("INSERT INTO objects (id, data) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data");
  const deleteObject = database.query("DELETE FROM objects WHERE id = ?");

  function keptParts<Part>(table: "configs" | "user_tags" | "recordings"): KeptParts<Part> {
    database.run(`CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, data TEXT NOT NULL)`);
    const read = database.query<{ id: string; data: string }, []>(`SELECT id, data FROM ${table}`);
    const write = database.query(`INSERT OR REPLACE INTO ${table} (id, data) VALUES (?, ?)`);
    const remove = database.query(`DELETE FROM ${table} WHERE id = ?`);
    return {
      all: () => new Map(read.all().map(({ id, data }) => [id, JSON.parse(data) as Part])),
      save(id, part) {
        if (part === undefined) remove.run(id);
        else write.run(id, JSON.stringify(part));
      },
    };
  }

  const readPrivate = database.query<{ data: string }, [string]>("SELECT data FROM private WHERE name = ?");
  const writePrivate = database.query("INSERT OR REPLACE INTO private (name, data) VALUES (?, ?)");
  const deletePrivate = database.query("DELETE FROM private WHERE name = ?");

  return {
    objects: () => readObjects.all().map(({ data }) => JSON.parse(data)),
    saveObject(object) {
      writeObject.run(object.id, JSON.stringify(object));
    },
    saveObjects: database.transaction((objects: readonly LiveObject[]) => {
      for (const object of objects) writeObject.run(object.id, JSON.stringify(object));
    }),
    removeObject(id) {
      deleteObject.run(id);
    },
    configs: keptParts("configs"),
    userTags: keptParts("user_tags"),
    recordings: keptParts("recordings"),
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
