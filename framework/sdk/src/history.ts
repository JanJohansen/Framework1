import { parseAddress, type F1Error, type History, type HistoryEntry, type HistoryRequest as SentRequest } from "@f1/protocol";
import type { ConnectionState, OutputEvent } from "./connection.ts";
import { isSameData } from "./same-data.ts";
import { callListener, type AddressSubscription, type Subscription } from "./subscriptions.ts";

/**
 * Which earlier entries to get: the latest `entries`, those of the last `seconds`, or those `from` a moment and `to` another. With
 * `maxEntries`, F1 compacts the answer when there are more, which suits a graph. Without anything, it is everything there is.
 */
export interface HistoryRequest extends Omit<SentRequest, "from" | "to"> {
  readonly from?: number | Date;
  readonly to?: number | Date;
}

/** The request as it is sent. */
export function sentRequest({ from, to, ...others }: HistoryRequest): SentRequest {
  return { ...others, ...(from !== undefined && { from: Number(from) }), ...(to !== undefined && { to: Number(to) }) };
}

export interface HistoryHost {
  subscribe(address: string): AddressSubscription;
  get(address: string, history: SentRequest): Promise<unknown>;
  addConnectionListener(listener: (state: ConnectionState) => void): () => void;
  /** For an error that nobody waits for. */
  reportRefused(address: string, error: F1Error): void;
}

/**
 * Subscribes to an output together with its history. `data` is the history, and what happens afterwards is added to its `entries`. An
 * entry that comes both live and with the history is there once. After compacted entries comes what the state is now. The history is asked for again
 * after the connection has been lost, so that what happened meanwhile is there too, and when the object goes offline or comes back, since only F1
 * knows whether something is unknown then.
 */
export function followHistory(host: HistoryHost, address: string, request: HistoryRequest): Subscription<History | undefined> {
  const asked = sentRequest(request);
  const live = host.subscribe(address);
  const online = host.subscribe(`${parseAddress(address).id}:online`);
  const listeners: ((history: History | undefined) => void)[] = [];
  const answered = Promise.withResolvers<void>();
  answered.promise.catch(() => {});
  let data: History | undefined;
  let hasListenedForReady = false;
  let isCancelled = false;
  /** Counts the questions, since an old answer must not replace a newer one. */
  let question = 0;
  /** What has arrived since the latest question, which can be in the answer too. `undefined` when there is an answer already. */
  let arrived: HistoryEntry[] | undefined;

  function change(next: History) {
    data = next;
    for (const listener of listeners) if (!isCancelled) callListener(listener, data);
  }

  function add(entry: HistoryEntry) {
    if (arrived) arrived.push(entry);
    else if (data) change({ ...data, entries: withinRequest([...data.entries, entry], asked) });
  }

  /**
   * What the state is now, if the last entry is compacted, since that says what it was on average, and not what holds from then on. An
   * event has no value, and of an object that is offline nothing is known.
   */
  function stateAfter(entries: readonly HistoryEntry[]): HistoryEntry[] {
    const last = entries.at(-1);
    const value = (live.data as { value?: unknown } | undefined)?.value;
    if (last === undefined || !("known" in last) || value === undefined || online.data !== true) return [];
    return [{ ts: last.until, value }];
  }

  function ask() {
    const number = ++question;
    arrived = [];
    host.get(address, asked).then(
      (answer) => {
        if (number !== question || isCancelled) return;
        const history = answer as History;
        const since = arrived!;
        arrived = undefined;
        const entries = [...history.entries, ...stateAfter(history.entries), ...since.filter((entry) => isMissingIn(history.entries, entry))];
        change({ ...history, entries: withinRequest(entries, asked) });
        answered.resolve();
      },
      (error: F1Error) => {
        // It is asked for again when the connection is back.
        if (number !== question || isCancelled || error.code === "offline") return;
        answered.reject(error);
        if (!hasListenedForReady) host.reportRefused(address, error);
      },
    );
  }

  live.onChange((output) => {
    const { value, ts } = (output ?? {}) as { value?: unknown; ts?: number };
    const last = (arrived?.at(-1) ?? data?.entries.at(-1)) as { ts?: number; value?: unknown } | undefined;
    // Something other than the value has changed, such as whether it is sent on demand.
    if (last !== undefined && value !== undefined && last.ts === ts && isSameData(last.value, value)) return;
    add(value === undefined ? { ts: ts ?? Date.now(), missing: true } : { ts: ts ?? Date.now(), value });
  });
  live.onEvent(({ ts, data }: OutputEvent) => add({ ts, value: data ?? null }));
  let isOnlineKnown = false;
  online.ready.then(
    () => (isOnlineKnown = true),
    () => {},
  );
  online.onChange((isOnline) => {
    if (!isOnlineKnown) return;
    if (data?.recording !== "off") return ask();
    // F1 has nothing of it, so what has been seen here is all there is.
    const { value } = (live.data ?? {}) as { value?: unknown };
    if (value !== undefined) add(isOnline === true ? { ts: Date.now(), value } : { ts: Date.now(), missing: true });
  });
  let wasConnected = true;
  const removeListener = host.addConnectionListener((state) => {
    if (state === "connected" && !wasConnected) ask();
    wasConnected = state === "connected";
  });
  ask();

  return {
    get data() {
      return data;
    },
    get ready() {
      hasListenedForReady = true;
      return answered.promise;
    },
    onChange: (listener) => void listeners.push(listener),
    onEvent: live.onEvent,
    onLost: live.onLost,
    cancel() {
      isCancelled = true;
      removeListener();
      live.cancel();
      online.cancel();
      answered.resolve();
    },
  };
}

/** Whether something that arrived live is not in the history already. */
function isMissingIn(entries: readonly HistoryEntry[], arrived: HistoryEntry): boolean {
  const last = entries.at(-1);
  if (last === undefined) return true;
  if ("until" in last && last.until !== undefined && !("missing" in last)) return arrived.ts > last.until;
  return !entries.some((entry) => entry.ts === arrived.ts && "missing" in entry === "missing" in arrived && isSameData(valueIn(entry), valueIn(arrived)));
}

function valueIn(entry: HistoryEntry): unknown {
  return "value" in entry ? entry.value : undefined;
}

/** Leaves out what has become too old for the request, so that a page that is open for days does not collect everything. */
function withinRequest(entries: readonly HistoryEntry[], { entries: count, seconds }: SentRequest): readonly HistoryEntry[] {
  if (count !== undefined) return entries.slice(-count);
  if (seconds === undefined) return entries;
  // The clock of this computer can be wrong, so the newest entry says what time it is. The state at the beginning is kept.
  const start = (entries.at(-1)?.ts ?? 0) - seconds * 1000;
  const first = entries.findIndex(({ ts }, index) => ts >= start || (entries[index + 1]?.ts ?? Infinity) > start);
  return first > 0 ? entries.slice(first) : entries;
}
