import { Database } from "bun:sqlite";

export function openHistory(file: string) {
  const database = new Database(file, { create: true });
  database.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;");
  database.exec("CREATE TABLE IF NOT EXISTS entry (port INTEGER, number INTEGER, time INTEGER, value, PRIMARY KEY (port, number)) WITHOUT ROWID");
  return { database, insert: database.prepare("INSERT INTO entry VALUES (?, ?, ?, ?)") };
}

// Four numbers per entry: port, number, time, value.
export function saveHistory(history: ReturnType<typeof openHistory>, entries: Float64Array) {
  history.database.exec("BEGIN");
  for (let index = 0; index < entries.length; index += 4) history.insert.run(entries[index]!, entries[index + 1]!, entries[index + 2]!, entries[index + 3]!);
  history.database.exec("COMMIT");
}
