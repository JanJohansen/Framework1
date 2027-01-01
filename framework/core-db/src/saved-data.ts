import { Database } from "bun:sqlite";
import type { LiveObject, PlainRecord } from "@f1/protocol";
import { DiskFullError, isDiskFull } from "./disk-full.ts";
import { renameOwners, type RenamedOwners } from "./renamed-owners.ts";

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
 * returns, and a function fails with a `DiskFullError` when there is no room. Several programs can have the same file open.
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
  /** Whether `all` or a port is recorded. */
  readonly recordings: KeptParts<Record<string, boolean>>;
  /** Always read from the file, since another program may have written it. */
  getPrivate(name: string): unknown;
  /** `null` removes it. */
  savePrivate(name: string, data: unknown): void;
  /** Writes something and removes it again, to see whether saving works. */
  trySaving(): void;
  close(): void;
}

export interface SavingOptions {
  /** Called each time something is about to be saved. A test throws here what a full disk gives. */
  beforeSaving?(): void;
  /** Called each time something could not be saved because the disk is full. */
  onDiskFull?(): void;
}

/** The private data that is written to see whether saving works. It is larger than a page of the file, so that a little room that is left over is not enough. */
const tried = "try-saving";
const triedLength = 20_000;

/** Without a file, everything is kept in memory and is gone afterwards. What belongs to a renamed owner gets its new name at once. */
export function openSavedData(file = ":memory:", renamed: RenamedOwners = {}, { beforeSaving, onDiskFull }: SavingOptions = {}): SavedData {
  /** Does all that is saved after the file has been opened. */
  function saving(write: () => void): void {
    try {
      beforeSaving?.();
      write();
    } catch (error) {
      if (!isDiskFull(error)) throw error;
      onDiskFull?.();
      throw new DiskFullError();
    }
  }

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
        saving(() => void (part === undefined ? remove.run(id) : write.run(id, JSON.stringify(part))));
      },
    };
  }

  const parts = { configs: keptParts<StoredConfiguration>("configs"), userTags: keptParts<Record<string, string[]>>("user_tags"), recordings: keptParts<Record<string, boolean>>("recordings") };
  withoutPolicyNames(database);
  renameOwners(database, renamed);

  const readPrivate = database.query<{ data: string }, [string]>("SELECT data FROM private WHERE name = ?");
  const writePrivate = database.query("INSERT OR REPLACE INTO private (name, data) VALUES (?, ?)");
  const deletePrivate = database.query("DELETE FROM private WHERE name = ?");

  const writeObjects = database.transaction((objects: readonly LiveObject[]) => {
    for (const object of objects) writeObject.run(object.id, JSON.stringify(object));
  });
  function savePrivate(name: string, data: unknown) {
    saving(() => void (data === null ? deletePrivate.run(name) : writePrivate.run(name, JSON.stringify(data))));
  }

  return {
    objects: () => readObjects.all().map(({ data }) => JSON.parse(data)),
    saveObject(object) {
      saving(() => void writeObject.run(object.id, JSON.stringify(object)));
    },
    saveObjects: (objects) => saving(() => writeObjects(objects)),
    removeObject(id) {
      saving(() => void deleteObject.run(id));
    },
    ...parts,
    getPrivate(name) {
      const row = readPrivate.get(name);
      return row ? JSON.parse(row.data) : undefined;
    },
    savePrivate,
    trySaving() {
      savePrivate(tried, "x".repeat(triedLength));
      savePrivate(tried, null);
    },
    close: () => database.close(),
  };
}

/**
 * Until 2026-12-26, `recording` was the name of a policy or `off`, both in what administrators had chosen and in what the author of a type
 * suggested. Now it is only yes or no, see ADR 0016. A file from before is changed when it is opened, all of it or nothing.
 */
function withoutPolicyNames(database: Database): void {
  const isRecorded = (chosen: unknown) => (typeof chosen === "string" ? chosen !== "off" : chosen);
  const changedChoices = (choices: Record<string, unknown>) => Object.fromEntries(Object.entries(choices).map(([port, chosen]) => [port, isRecorded(chosen)]));

  function rewrite(table: "recordings" | "objects", changed: (data: any) => unknown) {
    const write = database.query(`UPDATE ${table} SET data = ? WHERE id = ?`);
    const rows = database.query<{ id: string; data: string }, []>(`SELECT id, data FROM ${table}${table === "objects" ? ` WHERE data LIKE '%"recording":%'` : ""}`).all();
    for (const { id, data } of rows) {
      const next = JSON.stringify(changed(JSON.parse(data)));
      if (next !== data) write.run(next, id);
    }
  }

  database.transaction(() => {
    rewrite("recordings", changedChoices);
    rewrite("objects", (object: LiveObject) => {
      if (object.recording !== undefined) object = { ...object, recording: changedChoices(object.recording) as Record<string, boolean> };
      const outputs = object.definition?.outputs;
      if (outputs === undefined) return object;
      const changed = Object.entries(outputs).map(([name, output]) => [name, output.recording === undefined ? output : { ...output, recording: isRecorded(output.recording) }]);
      return { ...object, definition: { ...object.definition, outputs: Object.fromEntries(changed) } };
    });
  })();
}
