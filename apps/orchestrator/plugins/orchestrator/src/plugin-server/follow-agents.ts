import type { Client, OutputEvent } from "@f1/sdk";
import { agent, type Entry } from "@orchestrator/sdk";
import type { Log, LoggedEntry } from "./log.ts";

interface ToldEntry extends Entry {
  readonly number: number;
  readonly session: string;
}

export interface FollowOptions {
  readonly log: Log;
  /** The ID of the task that a session is about, if it is about one. */
  taskOf(session: string): string | undefined;
  /** Called for each entry that is new or has ended, when it has been saved. */
  onSaved(entry: LoggedEntry): void;
}

/**
 * Saves everything that every agent does in the log, for as long as the program runs. The harness numbers what it tells. When a number is missing, or there has been no
 * contact, the harness is asked for what came after the last one, so nothing is missing after the orchestrator has been restarted while an agent worked.
 */
export async function followAgents(f1: Client, { log, taskOf, onSaved }: FollowOptions): Promise<void> {
  const followed = new Map<string, { catchUp(): void; stop(): void }>();
  const agents = f1.subscribe({ type: agent }, ["outputs.session.value"]);

  function follow(id: string) {
    let session = agents.data[id]?.outputs.session?.value ?? "";
    /** Everything up to this number has been saved. */
    let savedTo = log.lastNumber(id, session);
    let asking: Promise<void> | undefined;
    let isMissingMore = false;

    function save(entry: ToldEntry) {
      const { session: of, ...told } = entry;
      const task = taskOf(of);
      onSaved(log.save(told, { agent: id, session: of, ...(task !== undefined && { task }) }));
    }

    function receive(entry: ToldEntry) {
      if (entry.session !== session) {
        session = entry.session;
        savedTo = log.lastNumber(id, session);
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
          if (isMissingMore && followed.has(id)) catchUp();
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
    followed.set(id, {
      catchUp,
      stop() {
        told.cancel();
        followed.delete(id);
        log.endOpen(id, session);
      },
    });
    catchUp();
  }

  agents.onChange((changes) => {
    for (const [id, change] of Object.entries(changes)) {
      if (change === null) followed.get(id)?.stop();
      else if (!followed.has(id)) follow(id);
    }
  });
  f1.onConnection((state) => {
    if (state === "connected") for (const { catchUp } of followed.values()) catchUp();
  });
  await agents.ready;
  for (const id of Object.keys(agents.data)) if (!followed.has(id)) follow(id);
  // What was going on when F1 was stopped goes on no longer.
  for (const { agent: id, session } of log.openSessions()) if (agents.data[id]?.outputs.session?.value !== session) log.endOpen(id, session);
}
