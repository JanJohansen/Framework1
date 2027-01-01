import type { Log, LogLine } from "@f1/core";

/** What the supervisor sets for the server when it keeps the log. One from before it did, which still runs after an update, does not. */
export const hasLogVariable = "F1_HAS_LOG";

/**
 * What the server writes to stdout for the supervisor, after `marker`, as one line of JSON. What it writes there is not lost when it fails a moment later, as a message would be, and it stays in order with the rest.
 */
export type MarkedLine =
  /** A line that the server has read from a plugin server or an update, for the window and the log. */
  | { readonly op: "line"; readonly line: Omit<LogLine, "ts"> }
  /** Something for whoever has the computer, which is not for the log. */
  | { readonly op: "show"; readonly text: string };

/** Begins a line that is for the supervisor. Nothing that F1 writes itself has this character, and what a plugin writes is inside the JSON. */
export const marker = "\u001e";
/** The message with which the server asks for the latest lines, and then each new one. */
export const followLog = "followLog";

/** What the supervisor sends to the server, besides `stop`. */
export interface FromSupervisor {
  readonly op: "log";
  readonly lines: readonly LogLine[];
  /** Whether they are the latest ones from before, and not new. */
  readonly isLatest: boolean;
}

/** The supervisor, as the server sees it. Get it with `findSupervisor`. */
export interface Supervisor {
  readonly log: Log;
  write(line: Omit<LogLine, "ts">): void;
  /** Writes a text in the window and the log of Docker, but not in the log that others can read. */
  show(text: string): void;
}

/** How many lines the server keeps, for pages that open the log later. */
const mostLines = 2000;

/** `undefined` when nobody keeps the log, as during development. Finished when the lines from before are there. To be called once. */
export async function findSupervisor(): Promise<Supervisor | undefined> {
  if (!process.send || process.env[hasLogVariable] !== "1") return undefined;
  // It is not meant for the plugins, which get all other variables.
  delete process.env[hasLogVariable];
  const mark = (line: MarkedLine) => console.log(marker + JSON.stringify(line));
  const listeners = new Set<(lines: readonly LogLine[]) => void>();
  const ready = Promise.withResolvers<void>();
  let latest: readonly LogLine[] = [];
  process.on("message", (message: FromSupervisor | string) => {
    if (typeof message === "string" || message.op !== "log") return;
    latest = [...latest, ...message.lines].slice(-mostLines);
    if (message.isLatest) return ready.resolve();
    for (const listener of listeners) listener(message.lines);
  });
  process.send(followLog);
  await ready.promise;
  return {
    log: {
      latest: () => latest,
      onLines(listener) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    },
    write: (line) => mark({ op: "line", line }),
    show: (text) => mark({ op: "show", text }),
  };
}
