/** One input or call that a client has used, with when it last did. */
export interface RequestedAddress {
  /** The address of the input or call, such as `hue/lamp-3:inputs.on` or `hue/lamp-3:calls.blink`. */
  readonly address: string;
  /** Milliseconds since 1970 in UTC, when the client last used it. */
  readonly ts: number;
}

/**
 * The inputs and calls that each client has used, and when it last did. The hub notes a request when it has accepted it,
 * and forgets a client's requests when its last connection ends. Only the most recent addresses of each client are kept, so
 * a client that asks for many things cannot make F1 keep them all. Nothing here is saved.
 */
export interface RequestLog {
  /** Notes that the client has used the address now, or at `ts`. Using it again makes it the most recent. */
  note(client: string, address: string, ts?: number): void;
  /** The addresses of a client, the most recently used first. Empty for a client that has none. */
  of(client: string): RequestedAddress[];
  /** Forgets everything of the client. */
  forget(client: string): void;
}

/** How many addresses are kept for each client, as the design says. */
export const keptRequestCount = 1000;

/** Creates an empty log. The limit is only changed by tests of the log itself. */
export function createRequestLog(limit = keptRequestCount): RequestLog {
  /** By client, and then by address. A `Map` keeps its order of insertion, so the first is the least recent. */
  const clients = new Map<string, Map<string, number>>();

  return {
    note(client, address, ts = Date.now()) {
      const addresses = clients.getOrInsertComputed(client, () => new Map<string, number>());
      // Deleting first moves an address that is used again to the end, where the most recent ones are.
      addresses.delete(address);
      addresses.set(address, ts);
      if (addresses.size <= limit) return;
      const leastRecent = addresses.keys().next().value;
      if (leastRecent !== undefined) addresses.delete(leastRecent);
    },

    of(client) {
      const addresses = clients.get(client);
      if (addresses === undefined) return [];
      return [...addresses].reverse().map(([address, ts]) => ({ address, ts }));
    },

    forget(client) {
      clients.delete(client);
    },
  };
}
