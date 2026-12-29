/** Messages and bytes, as counted or as a rate. Bytes are the length of the text of the messages, without what the network adds. */
export interface TrafficCount {
  readonly messages: number;
  readonly bytes: number;
}

/** What a client sends to F1, and what F1 writes to it, per second. This is the value of the debug output `_traffic`. */
export interface Traffic {
  /** From the client to F1. */
  readonly from: TrafficCount;
  /** From F1 to the client, counted when each message is written. */
  readonly to: TrafficCount;
}

/**
 * Counts the traffic of each client, and gives it per second. Nothing is counted for a client until `start` is called, and
 * nothing is counted after `stop`, so that a client that nobody looks at costs nothing. The first rate comes at least a second
 * after `start`, or a moment less, since a timer is not exact. Each rate covers the time since the one before, and the counts start again from zero. When it is asked for earlier than that, it is
 * the last one.
 */
export interface TrafficCounter {
  start(name: string, now?: number): void;
  stop(name: string): void;
  /** Counts one message of the client, in one direction. Nothing happens for a client that is not counted. */
  count(name: string, direction: keyof Traffic, bytes: number): void;
  /** The rate of the last whole second or more, or `undefined` if the client is not counted or the first second has not passed yet. */
  perSecond(name: string, now?: number): Traffic | undefined;
}

/** In milliseconds. The first rate, and the interval of each one after it. */
const rateInterval = 1000;
/** In milliseconds. How much too early a timer can be. Without it, a rate would sometimes be shown a whole second late. */
const timerError = 50;

interface Counting {
  since: number;
  from: TrafficCount;
  to: TrafficCount;
  /** The rate that was given last. */
  last?: Traffic;
}

export function createTrafficCounter(): TrafficCounter {
  const counting = new Map<string, Counting>();

  return {
    start(name, now = Date.now()) {
      counting.set(name, { since: now, from: { messages: 0, bytes: 0 }, to: { messages: 0, bytes: 0 } });
    },

    stop(name) {
      counting.delete(name);
    },

    count(name, direction, bytes) {
      const counts = counting.get(name);
      if (counts === undefined) return;
      const total = counts[direction];
      counts[direction] = { messages: total.messages + 1, bytes: total.bytes + bytes };
    },

    perSecond(name, now = Date.now()) {
      const counts = counting.get(name);
      if (counts === undefined) return undefined;
      const elapsed = now - counts.since;
      if (elapsed < rateInterval - timerError) return counts.last;
      const perSecond = (total: TrafficCount): TrafficCount => ({
        messages: Math.round((total.messages * 1000) / elapsed),
        bytes: Math.round((total.bytes * 1000) / elapsed),
      });
      const rate = { from: perSecond(counts.from), to: perSecond(counts.to) };
      counting.set(name, { since: now, from: { messages: 0, bytes: 0 }, to: { messages: 0, bytes: 0 }, last: rate });
      return rate;
    },
  };
}
