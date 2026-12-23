const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Who uses the selected object: each client that subscribes to it, and to which of its parts. It is worked out from what every
 * client says it subscribes to, which F1 computes for each client. A query does not count as use of what it finds, since the
 * address of a query names the query and not the object, so nothing is counted for it.
 */

/** One client that subscribes to the object, with the parts of the object that it subscribes to. */
export interface UserLine {
  /** The ID of the client, such as `client/kitchen`. */
  readonly clientId: string;
  /** Whether it is the client of this browser, which the panel marks, since the panel itself subscribes to the object. */
  readonly isThisBrowser: boolean;
  /** What of the object it subscribes to, sorted, such as `everything`, `output on` or `input brightness`. */
  readonly ports: readonly string[];
}

/** What each client says it subscribes to, given by the ID of the client. A client whose value has not arrived has none. */
export interface SubscriptionsOfClient {
  readonly outputs?: { readonly _subscriptions?: { readonly value?: unknown } };
}

/**
 * The clients that subscribe to the object, with the parts they subscribe to, sorted by ID. A client that subscribes to nothing
 * of the object is left out. `thisClientId` is the ID of the client of this browser.
 */
export function usersOf(objectId: string, subscriptionsByClient: ReadonlyMap<string, readonly string[]>, thisClientId: string): UserLine[] {
  const lines: UserLine[] = [];
  for (const [clientId, addresses] of subscriptionsByClient) {
    const ports = new Set<string>();
    for (const address of addresses) {
      const port = portOf(address, objectId);
      if (port !== undefined) ports.add(port);
    }
    if (ports.size > 0) lines.push({ clientId, isThisBrowser: clientId === thisClientId, ports: [...ports].sort(compare) });
  }
  return lines.sort((first, second) => compare(first.clientId, second.clientId));
}

/**
 * The addresses that each client subscribes to, from the matches of a query for clients that has the output `_subscriptions`
 * followed. A client whose value has not arrived yet is given no addresses.
 */
export function subscriptionsByClient(matches: Readonly<Record<string, SubscriptionsOfClient>>): Map<string, string[]> {
  return new Map(
    Object.entries(matches).map(([clientId, client]) => {
      const value = client.outputs?._subscriptions?.value;
      return [clientId, Array.isArray(value) ? value.filter((address): address is string => typeof address === "string") : []];
    }),
  );
}

/**
 * The part of the object that an address leads to, in words: `everything` for the whole object, `output on` for an output and
 * `all outputs` for every output together. `undefined` for an address that leads to nothing of the object.
 */
function portOf(address: string, objectId: string): string | undefined {
  if (address === objectId) return "everything";
  if (!address.startsWith(`${objectId}:`)) return undefined;
  const [kind, name] = address.slice(objectId.length + 1).split(".");
  if (kind !== "outputs" && kind !== "inputs") return undefined;
  const singular = kind === "outputs" ? "output" : "input";
  return name === undefined ? `all ${kind}` : `${singular} ${name}`;
}
