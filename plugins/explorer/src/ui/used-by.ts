const { compare } = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Who uses the selected object: each client that subscribes to it, and each client that has asked it for something, with the
 * part in question. It is worked out from what every client says of itself, which F1 computes for each client. A query does not
 * count as use of what it finds, since the address of a query names the query and not the object, so nothing is counted for it.
 */

/** One input or call that a client has used, with when it last did. */
export interface RequestedPart {
  /** The address, such as `hue/lamp-3:inputs.on`. */
  readonly address: string;
  /** Milliseconds since 1970 in UTC. */
  readonly ts: number;
}

/** What a client says of itself: what it subscribes to, and what it has asked for, the most recent first. */
export interface ClientActivity {
  readonly subscriptions: readonly string[];
  readonly requests: readonly RequestedPart[];
}

/** One thing that a client has asked the object for, such as an input or a call, with when it last did. */
export interface AskLine {
  /** In words, such as `input on` or `call blink`. */
  readonly port: string;
  readonly ts: number;
}

/** One client that uses the object, with the parts it subscribes to and the parts it has asked for. */
export interface UserLine {
  /** The ID of the client, such as `client/kitchen`. */
  readonly clientId: string;
  /** Whether it is the client of this browser, which the panel marks, since the panel itself subscribes to the object. */
  readonly isThisBrowser: boolean;
  /** What of the object it subscribes to, sorted, such as `everything`, `output on` or `input brightness`. */
  readonly ports: readonly string[];
  /** What it has asked the object for, the most recent first. Each part once, with its latest time. */
  readonly asks: readonly AskLine[];
}

/**
 * The clients that use the object, sorted by ID. A client that neither subscribes to nor asks for anything of the object is left
 * out. `thisClientId` is the ID of the client of this browser.
 */
export function usersOf(objectId: string, activityByClient: ReadonlyMap<string, ClientActivity>, thisClientId: string): UserLine[] {
  const lines: UserLine[] = [];
  for (const [clientId, { subscriptions, requests }] of activityByClient) {
    const ports = new Set<string>();
    for (const address of subscriptions) {
      const port = portOf(address, objectId);
      if (port !== undefined) ports.add(port);
    }
    const asks = asksOf(requests, objectId);
    if (ports.size === 0 && asks.length === 0) continue;
    lines.push({ clientId, isThisBrowser: clientId === thisClientId, ports: [...ports].sort(compare), asks });
  }
  return lines.sort((first, second) => compare(first.clientId, second.clientId));
}

/**
 * What each client says of itself, from the matches of a query for clients that has the outputs `_subscriptions` and `_requests`
 * followed. A client whose values have not arrived yet has nothing.
 */
export function activityByClient(matches: Readonly<Record<string, ClientOutputs>>): Map<string, ClientActivity> {
  return new Map(
    Object.entries(matches).map(([clientId, client]) => {
      const subscriptions = client.outputs?._subscriptions?.value;
      const requests = client.outputs?._requests?.value;
      return [
        clientId,
        {
          subscriptions: Array.isArray(subscriptions) ? subscriptions.filter((address): address is string => typeof address === "string") : [],
          requests: Array.isArray(requests) ? requests.filter(isRequestedPart) : [],
        },
      ];
    }),
  );
}

/** The outputs of a client that the panel needs. Each is as the query gives it, with its value. */
export interface ClientOutputs {
  readonly outputs?: {
    readonly _subscriptions?: { readonly value?: unknown };
    readonly _requests?: { readonly value?: unknown };
  };
}

function isRequestedPart(value: unknown): value is RequestedPart {
  return typeof value === "object" && value !== null && typeof (value as RequestedPart).address === "string" && typeof (value as RequestedPart).ts === "number";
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

/** The inputs and calls of the object that were asked for, in the order given, each part once with its latest time. */
function asksOf(requests: readonly RequestedPart[], objectId: string): AskLine[] {
  const seen = new Set<string>();
  const asks: AskLine[] = [];
  for (const { address, ts } of requests) {
    if (!address.startsWith(`${objectId}:`)) continue;
    const [kind, name] = address.slice(objectId.length + 1).split(".");
    if (name === undefined || (kind !== "inputs" && kind !== "calls")) continue;
    const port = `${kind === "inputs" ? "input" : "call"} ${name}`;
    if (seen.has(port)) continue;
    seen.add(port);
    asks.push({ port, ts });
  }
  return asks;
}
