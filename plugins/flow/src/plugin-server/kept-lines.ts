/** A line of a log, as those who look at it get it. */
export interface KeptLine {
  /** Milliseconds since 1970 in UTC. */
  readonly ts: number;
  readonly text: string;
}

/**
 * The latest lines of a block Log. It belongs to the engine and not to the thread of the flow, since the thread ends each time the flow is deployed.
 * Make one with `createKeptLines`.
 */
export interface KeptLines {
  /** Adds a line. What is not a text becomes JSON. */
  write(value: unknown): void;
  clear(): void;
  /** Changes how many are kept, and removes the first ones that are too many. */
  setMost(most: number): void;
  /** All of them by their numbers, which only grow. For showing them at once, so they count as shown. */
  showAll(): Record<string, KeptLine>;
  /** Nothing is shown any more. */
  stop(): void;
}

/** In milliseconds. A script can write very often, so what comes within this time is shown together. */
const showEvery = 100;
/** In characters. The same as for the other log of a script. */
const longestLine = 1000;

/** `show` gets what is new since the last time, by number, and `null` for each line that is gone. */
export function createKeptLines(most: number, show: (changes: Record<string, KeptLine | null>) => void): KeptLines {
  const lines = new Map<number, KeptLine>();
  let lastNumber = 0;
  /** The number of the last line that has been shown. */
  let lastShown = 0;
  let changes: Record<string, KeptLine | null> = {};
  let waiting: ReturnType<typeof setTimeout> | undefined;

  function showSoon() {
    waiting ??= setTimeout(() => {
      waiting = undefined;
      const shown = changes;
      changes = {};
      lastShown = lastNumber;
      if (Object.keys(shown).length > 0) show(shown);
    }, showEvery);
  }
  function remove(number: number) {
    lines.delete(number);
    // Nobody has to hear that a line is gone that they never got.
    if (number > lastShown) delete changes[number];
    else changes[number] = null;
  }
  function removeFirst() {
    for (const number of lines.keys()) {
      if (lines.size <= most) return;
      remove(number);
    }
  }

  return {
    write(value) {
      const text = typeof value === "string" ? value : (JSON.stringify(value) ?? "");
      const line = { ts: Date.now(), text: text.length > longestLine ? `${text.slice(0, longestLine - 1)}…` : text };
      lines.set(++lastNumber, line);
      changes[lastNumber] = line;
      removeFirst();
      showSoon();
    },
    clear() {
      for (const number of [...lines.keys()]) remove(number);
      showSoon();
    },
    setMost(wanted) {
      most = wanted;
      removeFirst();
      showSoon();
    },
    showAll() {
      lastShown = lastNumber;
      return Object.fromEntries(lines);
    },
    stop: () => clearTimeout(waiting),
  };
}
