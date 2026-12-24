import type { HistoryChange } from "./storage.ts";

/** How many changes wait at most, while the disk is full or the file cannot be used. They take some tens of megabytes. */
const mostWaiting = 100_000;

/**
 * Holds the changes until they have been saved. What could not be saved is tried again together with the next, so that nothing is missing
 * when the problem is over. If there are too many, only how each port is recorded and its latest value are left, and the time before that is a gap.
 */
export interface UnsavedChanges {
  add(changes: readonly HistoryChange[]): void;
  /** Gives all of them to the function, and forgets them unless it fails. */
  saveWith(save: (changes: readonly HistoryChange[]) => void): void;
}

export function createUnsavedChanges(most = mostWaiting): UnsavedChanges {
  let waiting: HistoryChange[] = [];

  return {
    add(changes) {
      waiting = waiting.length === 0 ? [...changes] : waiting.concat(changes);
      if (waiting.length > most) waiting = shortened(waiting);
    },
    saveWith(save) {
      if (waiting.length === 0) return;
      save(waiting);
      waiting = [];
    },
  };
}

function shortened(changes: readonly HistoryChange[]): HistoryChange[] {
  return [...Map.groupBy(changes, ({ address }) => address)].flatMap(([address, ofPort]) => {
    const recorded = ofPort.findLast(({ op }) => op === "record");
    const heard = ofPort.filter((change) => change.op !== "record");
    const [first] = heard;
    const last = heard.at(-1);
    if (first === undefined || last === undefined) return recorded ? [recorded] : [];
    // After an event, it is only known that F1 hears the next one.
    const latest: HistoryChange = last.op === "event" ? { op: "known", address, ts: last.ts } : last;
    return [...(recorded ? [recorded] : []), { op: "unknown", address, ts: first.ts }, latest];
  });
}
