import { Database } from "bun:sqlite";
import type { Entry } from "@orchestrator/sdk";

/** An entry with what it belongs to. `position` is its place in the whole log, and grows with time. */
export interface LoggedEntry extends Entry {
  readonly position: number;
  /** The ID of the agent. */
  readonly agent: string;
  readonly session: string;
  /** The ID of the task that the session is about, if it is about one. */
  readonly task?: string;
  /** The number that the harness gave it when it was last told about. */
  readonly number: number;
}

export interface EntriesWanted {
  readonly agent?: string;
  readonly session?: string;
  readonly task?: string;
  /** Only entries with a lower position, for whoever goes back in time. */
  readonly before?: number;
  /** Only entries that had not ended at this moment, in milliseconds. */
  readonly from?: number;
  /** Only entries that began before this moment. */
  readonly to?: number;
  /** How many at most. The latest are given. */
  readonly limit?: number;
}

export interface EntriesFound {
  /** The oldest first. */
  readonly entries: readonly LoggedEntry[];
  readonly hasEarlier: boolean;
}

/** What an entry is saved with. */
export interface Belongs {
  readonly agent: string;
  readonly session: string;
  readonly task?: string;
}

/**
 * Everything that agents have done, in a SQLite file. Get it with `openLog`. An entry is saved when it begins and again when it ends, and is still one entry, in the
 * place where it began. It is a file of the orchestrator and not a part of the Core DB, since the texts are long, many, and read again as they were.
 */
export interface Log {
  /** Returns the entry as it is in the log. One that is older than what is saved changes nothing, as when all entries of a session are read again. */
  save(entry: Entry & { number: number }, belongs: Belongs): LoggedEntry;
  read(wanted: EntriesWanted): EntriesFound;
  /** The highest number that is saved of the session, or 0. */
  lastNumber(agent: string, session: string): number;
  /** The sessions with entries that have begun and not ended. */
  openSessions(): Belongs[];
  /** Ends what is open in a session that is over. Nobody knows when it ended, so it gets the time of the last thing that is known about the session. */
  endOpen(agent: string, session: string): void;
  /** Removes entries that began before the moment, and returns how many. */
  removeBefore(moment: number): number;
  close(): void;
}

const mostAtOnce = 500;

interface Row {
  position: number;
  agent: string;
  session: string;
  task: string | null;
  number: number;
  content: string;
}

/** `:memory:` is for tests. */
export function openLog(file: string): Log {
  const database = new Database(file, { create: true, strict: true });
  database.run("PRAGMA journal_mode = WAL");
  database.run("PRAGMA synchronous = NORMAL");
  // A position is never used again, since somebody can be reading while old entries are removed.
  database.run(`CREATE TABLE IF NOT EXISTS entries (
    position INTEGER PRIMARY KEY AUTOINCREMENT, agent TEXT NOT NULL, session TEXT NOT NULL, task TEXT, entry TEXT NOT NULL,
    number INTEGER NOT NULL, began INTEGER NOT NULL, ended INTEGER, content TEXT NOT NULL, UNIQUE (agent, session, entry))`);
  database.run("CREATE INDEX IF NOT EXISTS by_agent ON entries (agent, position)");
  database.run("CREATE INDEX IF NOT EXISTS by_task ON entries (task, position)");
  database.run("CREATE INDEX IF NOT EXISTS by_time ON entries (began)");
  database.run("CREATE INDEX IF NOT EXISTS still_open ON entries (agent, session) WHERE ended IS NULL");

  const insert = database.query(`INSERT INTO entries (agent, session, task, entry, number, began, ended, content) VALUES ($agent, $session, $task, $entry, $number, $began, $ended, $content)
    ON CONFLICT (agent, session, entry) DO UPDATE SET number = excluded.number, ended = excluded.ended, content = excluded.content WHERE excluded.number > number`);
  const one = database.query<Row, [string, string, string]>("SELECT * FROM entries WHERE agent = ? AND session = ? AND entry = ?");

  return {
    save({ number, ...entry }, { agent, session, task }) {
      insert.run({ agent, session, task: task ?? null, entry: entry.id, number, began: entry.start, ended: entry.end ?? null, content: JSON.stringify(entry) });
      return entryIn(one.get(agent, session, entry.id)!);
    },
    read({ agent, session, task, before, from, to, limit = 200 }) {
      const conditions: string[] = [];
      const values: (string | number)[] = [];
      const add = (condition: string, value: string | number | undefined) => {
        if (value === undefined) return;
        conditions.push(condition);
        values.push(value);
      };
      add("agent = ?", agent);
      add("session = ?", session);
      add("task = ?", task);
      add("position < ?", before);
      add("(ended IS NULL OR ended >= ?)", from);
      add("began < ?", to);
      const count = Math.max(1, Math.min(limit, mostAtOnce));
      const rows = database.query<Row, (string | number)[]>(`SELECT * FROM entries ${conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""} ORDER BY position DESC LIMIT ?`).all(...values, count + 1);
      return { entries: rows.slice(0, count).reverse().map(entryIn), hasEarlier: rows.length > count };
    },
    lastNumber: (agent, session) => database.query<{ last: number | null }, [string, string]>("SELECT max(number) AS last FROM entries WHERE agent = ? AND session = ?").get(agent, session)?.last ?? 0,
    openSessions: () =>
      database
        .query<Pick<Row, "agent" | "session" | "task">, []>("SELECT DISTINCT agent, session, task FROM entries WHERE ended IS NULL")
        .all()
        .map(({ agent, session, task }) => ({ agent, session, ...(task !== null && { task }) })),
    endOpen(agent, session) {
      const last = database.query<{ last: number }, [string, string]>("SELECT max(max(began, coalesce(ended, 0))) AS last FROM entries WHERE agent = ? AND session = ?").get(agent, session)!.last;
      database.query("UPDATE entries SET ended = $last, content = json_set(content, '$.end', $last) WHERE agent = $agent AND session = $session AND ended IS NULL").run({ last, agent, session });
    },
    removeBefore: (moment) => database.query("DELETE FROM entries WHERE began < ?").run(moment).changes,
    close: () => database.close(),
  };
}

function entryIn({ position, agent, session, task, number, content }: Row): LoggedEntry {
  return { ...(JSON.parse(content) as Entry), position, agent, session, number, ...(task !== null && { task }) };
}
