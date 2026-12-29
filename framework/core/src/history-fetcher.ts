import type { CoreDb } from "@f1/core-db";
import { F1Error, isRecord, ownerOf, type EarlierHistory, type HistoryEntry, type HistoryPeriod } from "@f1/protocol";

/** An output whose history could not be fetched, and why. It is tried again. */
export interface NotFetched {
  readonly address: string;
  readonly reason: string;
}

/** How far the fetching is. */
export interface FetchingStatus {
  /** How many outputs there is something left to ask about. Those that could not be fetched are not among them. */
  readonly left: number;
  /** How many have been asked about since the fetching began that goes on now, or that was the last. */
  readonly done: number;
  /** How many were left when the last round ended, since their owner could not be asked. They come in the next. */
  readonly waiting: number;
  /** When everything had been asked about the last time. Missing until it has. */
  readonly finishedAt?: number;
  readonly notFetched: readonly NotFetched[];
}

export interface HistoryFetcherOptions {
  coreDb: CoreDb;
  /** Asks the owner of the output. Gives its answer as it is, or fails with an `F1Error`. */
  ask(address: string, period: HistoryPeriod): Promise<unknown>;
  /**
   * How long it waits before it asks about something, and between two rounds, in milliseconds. What has just happened can still be on its way to where the owner
   * has its history from.
   */
  after: number;
  /** Called each time `status` has changed. */
  changed(): void;
}

/**
 * Fills the history with what the owners of the outputs know from before F1 recorded them, and from when F1 was not running. `createHistoryFetcher` makes it, and it
 * goes on by itself from `start` to `stop`: it finds out what is missing, asks each owner about one time of one output after another, and puts the answers into the
 * history. The Core DB remembers what has been asked, so it goes on where it was after a restart.
 */
export interface HistoryFetcher {
  start(): void;
  /** Asks about everything that is not known once more. */
  again(): Promise<void>;
  status(): FetchingStatus;
  stop(): void;
}

/** After so many outputs in a row that failed, something is wrong with all of them, such as a lost connection. The rest waits for the next round. */
const mostFailures = 3;

export function createHistoryFetcher({ coreDb, ask, after, changed }: HistoryFetcherOptions): HistoryFetcher {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isBusy = false;
  let isAskedAgain = false;
  let hasStopped = false;
  let left = 0;
  let done = 0;
  let waiting = 0;
  let finishedAt: number | undefined;
  /** Whether anything has been asked about in this round. */
  let hasAsked = false;
  const problems = new Map<string, string>();

  async function round() {
    isBusy = true;
    hasAsked = false;
    isAskedAgain = false;
    // It is tried again the next time, and the Core DB says itself what is wrong with it.
    const hasLooked = await fetchAll().then(() => true, () => false);
    isBusy = false;
    waiting = left;
    // A round that finds nothing to do is no news.
    if (hasLooked && !isAskedAgain && !hasStopped && waiting === 0 && (finishedAt === undefined || hasAsked)) finishedAt = Date.now();
    if (left !== 0 || hasLooked) show(0);
    if (!hasStopped) timer = setTimeout(round, isAskedAgain ? 0 : after);
  }

  async function fetchAll() {
    const missing = Map.groupBy(await coreDb.missingHistory(Date.now() - after), ({ address }) => address);
    for (const address of problems.keys()) if (!missing.has(address)) problems.delete(address);
    if (missing.size === 0 && left === 0 && problems.size === 0) return;
    const next = [...missing.keys()].filter((address) => !problems.has(address)).length;
    // What only waited goes on where it was.
    if (next > 0 && waiting === 0) done = 0;
    show(next);
    // What failed the last time comes last, so that it never keeps the others from being asked about.
    const inTurn = [...missing].sort(([first], [second]) => Number(problems.has(first)) - Number(problems.has(second)));
    const byOwner = Map.groupBy(inTurn, ([address]) => ownerOf(address));
    await Promise.all([...byOwner.values()].map(fetchFrom));
  }

  /** Asks one owner about its outputs, one at a time. */
  async function fetchFrom(outputs: readonly [address: string, periods: readonly HistoryPeriod[]][]) {
    let failures = 0;
    for (const [address, periods] of outputs) {
      if (hasStopped || failures >= mostFailures) return;
      const hadFailed = problems.has(address);
      try {
        for (const period of periods) await fetchPeriod(address, period);
        problems.delete(address);
        failures = 0;
      } catch (error) {
        // The owner is gone, and its objects with it. It is asked again when it is back.
        if (error instanceof F1Error && (error.code === "offline" || error.code === "result-unknown")) return;
        problems.set(address, error instanceof Error ? error.message : String(error));
        failures++;
      }
      hasAsked = true;
      if (!hadFailed) done++;
      show(hadFailed ? left : left - 1);
    }
  }

  async function fetchPeriod(address: string, { from, to }: HistoryPeriod) {
    while (from < to && !hasStopped) {
      const { entries, to: end = to } = await askOwner(address, { from, to });
      await coreDb.fillHistory(address, { from, to: end, entries });
      from = end;
    }
  }

  async function askOwner(address: string, period: HistoryPeriod): Promise<EarlierHistory> {
    try {
      return readAnswer(await ask(address, period), period);
    } catch (error) {
      if (!(error instanceof F1Error) || error.code !== "not-found") throw error;
      return { entries: [{ ts: period.from, missing: true, until: period.to }] };
    }
  }

  function show(next: number) {
    left = next;
    changed();
  }

  return {
    start: () => void (timer = setTimeout(round, after)),
    async again() {
      await coreDb.askForHistoryAgain();
      problems.clear();
      isAskedAgain = true;
      waiting = 0;
      if (isBusy || hasStopped) return;
      clearTimeout(timer);
      void round();
    },
    status: () => ({ left, done, waiting, finishedAt, notFetched: [...problems].map(([address, reason]) => ({ address, reason })) }),
    stop() {
      hasStopped = true;
      clearTimeout(timer);
    },
  };
}

/** Checks the form of what an owner has answered. */
function readAnswer(data: unknown, { from, to }: HistoryPeriod): EarlierHistory {
  if (!isRecord(data) || !Array.isArray(data.entries)) throw wrong('must have a list of entries, as "entries"');
  if (data.to !== undefined && !(Number.isFinite(data.to) && (data.to as number) > from)) throw wrong('does not get any further. "to" must be a time after the beginning of what was asked about');
  let last = -Infinity;
  for (const entry of data.entries as unknown[]) {
    if (!isRecord(entry) || !Number.isFinite(entry.ts)) throw wrong('has an entry without a time, as "ts"');
    if ((entry.ts as number) < last) throw wrong("must have its entries in the order of time");
    last = entry.ts as number;
    const problem = problemWithEntry(entry);
    if (problem !== undefined) throw wrong(problem);
  }
  return { entries: data.entries as HistoryEntry[], to: data.to === undefined ? to : Math.min(data.to as number, to) };
}

function problemWithEntry({ ts, value, missing, until, known, count, average, min, max, durations }: Record<string, unknown>): string | undefined {
  const isAfter = Number.isFinite(until) && (until as number) > (ts as number);
  if (missing !== undefined) return missing === true && (until === undefined || isAfter) ? undefined : 'has an entry with a wrong "missing"';
  if (known === undefined) return value === undefined ? 'has an entry without a "value"' : undefined;
  if (!isAfter || !Number.isFinite(known) || !Number.isFinite(count)) return 'has a compacted entry without "until", "known" or "count"';
  const isNumber = [average, min, max].every(Number.isFinite);
  const isChoice = Array.isArray(durations) && durations.every((each) => isRecord(each) && each.value !== undefined && Number.isFinite(each.duration));
  return isNumber || isChoice ? undefined : 'has a compacted entry without "average", "min" and "max", or "durations"';
}

function wrong(problem: string): F1Error {
  return new F1Error("invalid", `The answer ${problem}`);
}
