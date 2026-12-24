const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Who uses the selected object: each client that subscribes to it, with the part in question. It is worked out from what every client
 * says of itself, which F1 computes for each client. A query does not count as use of what it finds, since the address of a query names
 * the query and not the object, so nothing is counted for it. Requests for an input or a call are not listed here; Architecture and
 * Programs show them.
 */

/** One input or call that a client has used, with when it last did. Programs and Architecture read these. */
export interface RequestedPart {
  /** The address, such as `hue/lamp-3:inputs.on`. */
  readonly address: string;
  /** Milliseconds since 1970 in UTC. */
  readonly ts: number;
}

/** What a client says of itself: what it subscribes to. */
export interface ClientActivity {
  readonly subscriptions: readonly string[];
}

/** One client that uses the object, with the parts of it that it subscribes to. */
export interface UserLine {
  /** The ID of the client, such as `client/kitchen`. */
  readonly clientId: string;
  /** Whether it is the client of this browser, which the panel marks, since the panel itself subscribes to the object. */
  readonly isThisBrowser: boolean;
  /** What of the object it subscribes to, sorted, such as `everything`, `output on` or `input brightness`. */
  readonly ports: readonly string[];
}

/**
 * The clients that subscribe to the object, sorted by ID. A client that subscribes to nothing of the object is left out.
 * `thisClientId` is the ID of the client of this browser.
 */
export function usersOf(objectId: string, activityByClient: ReadonlyMap<string, ClientActivity>, thisClientId: string): UserLine[] {
  const lines: UserLine[] = [];
  for (const [clientId, { subscriptions }] of activityByClient) {
    const ports = new Set<string>();
    for (const address of subscriptions) {
      const port = portOf(address, objectId);
      if (port !== undefined) ports.add(port);
    }
    if (ports.size === 0) continue;
    lines.push({ clientId, isThisBrowser: clientId === thisClientId, ports: [...ports].sort(compare) });
  }
  return lines.sort((first, second) => compare(first.clientId, second.clientId));
}

/**
 * What each client says of itself, from the matches of a query for clients that has the output `_subscriptions` followed. A client
 * whose value has not arrived yet has nothing.
 */
export function activityByClient(matches: Readonly<Record<string, ClientOutputs>>): Map<string, ClientActivity> {
  return new Map(
    Object.entries(matches).map(([clientId, client]) => {
      const subscriptions = client.outputs?._subscriptions?.value;
      return [clientId, { subscriptions: Array.isArray(subscriptions) ? subscriptions.filter((address): address is string => typeof address === "string") : [] }];
    }),
  );
}

/** The outputs of a client that the panel needs. Each is as the query gives it, with its value. */
export interface ClientOutputs {
  readonly outputs?: {
    readonly _subscriptions?: { readonly value?: unknown };
  };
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
