import type { Client, OutputEvent } from "@f1/sdk";
import { agent, type Entry } from "@f1/orchestrator-sdk";
import type { LoggedEntry } from "../types/own-types.ts";
import type { Belongs, Log } from "./log.ts";

interface ToldEntry extends Entry {
  readonly number: number;
  readonly session: string;
}

export interface SaveOptions {
  readonly log: Log;
  /** What the entries of an agent of a harness are saved as. An agent gets a new ID with another harness, and is still the same member. */
  belongsTo(agent: string, session: string): Belongs;
  /** Called for each entry that is new or has ended, when it has been saved. */
  onSaved(entry: LoggedEntry): void;
}

/**
 * Saves everything that every agent does in the log, for as long as the program runs. The harness numbers what it tells. When a number is missing, or there has been no
 * contact, the harness is asked for what came after the last one, so nothing is missing after the orchestrator has been restarted while an agent worked.
 */
export async function saveEntries(f1: Client, { log, belongsTo, onSaved }: SaveOptions): Promise<void> {
  const subscribed = new Map<string, { catchUp(): void; stop(): void }>();
  const agents = f1.subscribe({ type: agent, online: true }, ["outputs.session.value"]);

  function subscribe(id: string) {
    let session = agents.data[id]?.outputs.session?.value ?? "";
    /** Everything up to this number has been saved. */
    let savedTo = lastNumber();
    let asking: Promise<void> | undefined;
    let isMissingMore = false;

    function lastNumber() {
      return log.lastNumber(belongsTo(id, session).agent, session);
    }

    function save(entry: ToldEntry) {
      const { session: of, ...told } = entry;
      onSaved(log.save(told, belongsTo(id, of)));
    }

    function receive(entry: ToldEntry) {
      if (entry.session !== session) {
        session = entry.session;
        savedTo = lastNumber();
      }
      if (entry.number <= savedTo) return;
      save(entry);
      if (entry.number === savedTo + 1) savedTo = entry.number;
      else catchUp();
    }

    /** One question at a time. What goes missing meanwhile is asked for afterwards. */
    function catchUp() {
      isMissingMore = asking !== undefined;
      asking ??= ask()
        .catch((error: Error) => console.error(`What ${id} did could not be read: ${error.message}`))
        .finally(() => {
          asking = undefined;
          if (isMissingMore && subscribed.has(id)) catchUp();
        });
    }

    async function ask() {
      const { entries } = (await f1.call(`${id}:calls.entriesAfter`, { number: savedTo })) as { entries: ToldEntry[] };
      for (const entry of [...entries].sort((first, second) => first.start - second.start || first.number - second.number)) {
        if (entry.session !== session) continue;
        save(entry);
        savedTo = Math.max(savedTo, entry.number);
      }
    }

    const told = f1.subscribe(`${id}:outputs.entry`);
    told.onEvent(({ data }: OutputEvent) => receive(data as ToldEntry));
    told.onLost(catchUp);
    subscribed.set(id, {
      catchUp,
      stop() {
        told.cancel();
        subscribed.delete(id);
        log.endOpen(belongsTo(id, session).agent, session);
      },
    });
    catchUp();
  }

  agents.onChange((changes) => {
    for (const [id, change] of Object.entries(changes)) {
      if (change === null) subscribed.get(id)?.stop();
      else if (!subscribed.has(id)) subscribe(id);
    }
  });
  f1.onConnection((state) => {
    if (state === "connected") for (const { catchUp } of subscribed.values()) catchUp();
  });
  await agents.ready;
  for (const id of Object.keys(agents.data)) if (!subscribed.has(id)) subscribe(id);
  // What was going on when F1 was stopped goes on no longer.
  const present = new Set(Object.values(agents.data).map(({ outputs }) => outputs.session?.value));
  for (const { agent: id, session } of log.openSessions()) if (!present.has(session)) log.endOpen(id, session);
}
