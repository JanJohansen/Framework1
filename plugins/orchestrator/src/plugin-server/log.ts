import { Database } from "bun:sqlite";
import type { Entry } from "@f1/orchestrator-sdk";
import { briefOf, type BriefEntry, type EntriesFound, type EntriesWanted, type EntryFound, type LoggedEntry, type PeriodFound } from "../types/own-types.ts";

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
  /** The same without the long texts, and therefore more at a time. */
  readBrief(wanted: EntriesWanted): PeriodFound;
  /** `undefined` when it is not there, or not any more. */
  get(position: number): EntryFound | undefined;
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
const mostBriefAtOnce = 2000;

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
    number INTEGER NOT NULL, began INTEGER NOT NULL, ended INTEGER, content TEXT NOT NULL, type TEXT, brief TEXT, UNIQUE (agent, session, entry))`);
  addMissingColumns(database);
  database.run("CREATE INDEX IF NOT EXISTS by_agent ON entries (agent, position)");
  database.run("CREATE INDEX IF NOT EXISTS by_task ON entries (task, position)");
  database.run("CREATE INDEX IF NOT EXISTS by_time ON entries (began)");
  database.run("CREATE INDEX IF NOT EXISTS still_open ON entries (agent, session) WHERE ended IS NULL");

  const insert = database.query(`INSERT INTO entries (agent, session, task, entry, number, began, ended, content, type, brief) VALUES ($agent, $session, $task, $entry, $number, $began, $ended, $content, $type, $brief)
    ON CONFLICT (agent, session, entry) DO UPDATE SET number = excluded.number, ended = excluded.ended, content = excluded.content, brief = excluded.brief WHERE excluded.number > number`);
  const one = database.query<Row, [string, string, string]>("SELECT * FROM entries WHERE agent = ? AND session = ? AND entry = ?");

  /** The latest that match, the oldest first, and whether there are more. */
  function find<Found>(columns: string, { agent, session, task, types, before, from, to }: EntriesWanted, count: number) {
    const conditions: string[] = [];
    const values: (string | number)[] = [];
    const add = (condition: string, ...given: (string | number | undefined)[]) => {
      if (given.includes(undefined)) return;
      conditions.push(condition);
      values.push(...(given as (string | number)[]));
    };
    add("agent = ?", agent);
    add("session = ?", session);
    add("task = ?", task);
    if (types) add(`type IN (${types.map(() => "?").join(", ")})`, ...types);
    add("position < ?", before);
    add("(ended IS NULL OR ended >= ?)", from);
    add("began < ?", to);
    const rows = database.query<Found, (string | number)[]>(`SELECT ${columns} FROM entries ${conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : ""} ORDER BY position DESC LIMIT ?`).all(...values, count + 1);
    return { rows: rows.slice(0, count).reverse(), hasEarlier: rows.length > count };
  }

  return {
    save({ number, ...entry }, { agent, session, task }) {
      insert.run({ agent, session, task: task ?? null, entry: entry.id, number, began: entry.start, ended: entry.end ?? null, content: JSON.stringify(entry), type: entry.type, brief: JSON.stringify(shortOf(entry)) });
      return entryIn(one.get(agent, session, entry.id)!);
    },
    read(wanted) {
      const { rows, hasEarlier } = find<Row>("*", wanted, countOf(wanted, 200, mostAtOnce));
      return { entries: rows.map(entryIn), hasEarlier };
    },
    readBrief(wanted) {
      const { rows, hasEarlier } = find<Omit<Row, "content"> & { brief: string }>("position, agent, session, task, number, brief", wanted, countOf(wanted, mostBriefAtOnce, mostBriefAtOnce));
      return { entries: rows.map(({ brief, task, ...row }) => ({ ...(JSON.parse(brief) as BriefEntry), ...row, ...(task !== null && { task }) })), hasEarlier };
    },
    get(position) {
      const row = database.query<Row, [number]>("SELECT * FROM entries WHERE position = ?").get(position);
      if (!row) return undefined;
      const beside = (which: string) => database.query<{ position: number | null }, [string, number]>(`SELECT ${which} FROM entries WHERE agent = ? AND position ${which.startsWith("max") ? "<" : ">"} ?`).get(row.agent, position)?.position;
      const [before, after] = [beside("max(position) AS position"), beside("min(position) AS position")];
      return { entry: entryIn(row), ...(before != null && { before }), ...(after != null && { after }) };
    },
    lastNumber: (agent, session) => database.query<{ last: number | null }, [string, string]>("SELECT max(number) AS last FROM entries WHERE agent = ? AND session = ?").get(agent, session)?.last ?? 0,
    openSessions: () =>
      database
        .query<Pick<Row, "agent" | "session" | "task">, []>("SELECT DISTINCT agent, session, task FROM entries WHERE ended IS NULL")
        .all()
        .map(({ agent, session, task }) => ({ agent, session, ...(task !== null && { task }) })),
    endOpen(agent, session) {
      const last = database.query<{ last: number }, [string, string]>("SELECT max(max(began, coalesce(ended, 0))) AS last FROM entries WHERE agent = ? AND session = ?").get(agent, session)!.last;
      database.query("UPDATE entries SET ended = $last, content = json_set(content, '$.end', $last), brief = json_set(brief, '$.end', $last) WHERE agent = $agent AND session = $session AND ended IS NULL").run({ last, agent, session });
    },
    removeBefore: (moment) => database.query("DELETE FROM entries WHERE began < ?").run(moment).changes,
    close: () => database.close(),
  };
}

/** What an entry has in a time line. What it belongs to has columns of its own. */
function shortOf(entry: Entry): Partial<BriefEntry> {
  const { position, agent, session, number, ...short } = briefOf({ ...entry, position: 0, agent: "", session: "", number: 0 });
  return short;
}

/** The first log had no columns for a time line. */
function addMissingColumns(database: Database): void {
  const columns = database.query<{ name: string }, []>("PRAGMA table_info(entries)").all();
  if (columns.some(({ name }) => name === "brief")) return;
  database.run("ALTER TABLE entries ADD COLUMN type TEXT");
  database.run("ALTER TABLE entries ADD COLUMN brief TEXT");
  database.run("UPDATE entries SET type = json_extract(content, '$.type'), brief = json_remove(content, '$.text', '$.request', '$.tool', '$.question')");
}

const countOf = ({ limit }: EntriesWanted, usual: number, most: number) => Math.max(1, Math.min(limit ?? usual, most));

function entryIn({ position, agent, session, task, number, content }: Pick<Row, "position" | "agent" | "session" | "task" | "number" | "content">): LoggedEntry {
  return { ...(JSON.parse(content) as Entry), position, agent, session, number, ...(task !== null && { task }) };
}
