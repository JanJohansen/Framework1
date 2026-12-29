import { isRecord, type HubMessage } from "@f1/protocol";
import { withNextPatch, type WaitingPatch } from "./waiting-patch.ts";

type Patch = Extract<HubMessage, { op: "patch" }>;
type Event = Extract<HubMessage, { op: "emit" }>;

/** How many events wait for a slow client, for each address. */
const mostWaitingEvents = 1000;

/** What `send` of a WebSocket in Bun returns: the number of bytes, or one of these. */
const nowWaiting = -1;
const dropped = 0;

export interface OutboxSocket {
  send(text: string): number;
  terminate(): void;
}

/**
 * Everything that the hub sends to one client goes through its outbox. As long as the client reads fast
 * enough, a message is sent at once. When Bun reports that data is waiting, the outbox keeps what comes
 * after it, because Bun would in the end drop messages without telling anybody. `resume` is called when the
 * client has caught up.
 *
 * Of the states, only the latest values are kept, and of the events the latest 1,000 for each address.
 * What others ask of an input is a state too, but it is never combined with the changes to the same object
 * that its owner follows. Everything else is kept as it is.
 */
export interface Outbox {
  send(message: HubMessage): void;
  /** The client has read what was waiting. */
  resume(): void;
  /** Sends the last message, which is to arrive even if everything that waits is given up. */
  finish(message: HubMessage): void;
}

/** Something that waits for its turn. A patch and an event can still change or disappear. */
type Waiting =
  | { type: "message"; message: HubMessage }
  | { type: "patch"; address: string; patch: WaitingPatch }
  | { type: "request"; part: string; message: Patch }
  | { type: "event"; message: Event };

interface WaitingEvents {
  /** In the order they happened. */
  events: Set<Waiting>;
  /** How many older ones have been dropped. */
  lost: number;
}

/**
 * `onWritten` is told the length of each message as it is written to the socket, which is what the traffic of a client counts. A
 * message that waits in the outbox is counted only when it is written, so a slow client shows what it was really sent.
 */
export function createOutbox(socket: OutboxSocket, onWritten?: (bytes: number) => void): Outbox {
  /** In the order it will be sent. Empty as long as the client reads fast enough. */
  const queue = new Set<Waiting>();
  /** The patches that a later one can be combined with, by the ID of the object. */
  const openPatches = new Map<string, Extract<Waiting, { type: "patch" }>>();
  /** What was last asked of each input, and the latest configuration of each object, by address. */
  const requests = new Map<string, Waiting>();
  const eventsByAddress = new Map<string, WaitingEvents>();
  let mustWait = false;

  function sendNow(message: HubMessage) {
    const text = JSON.stringify(message);
    const result = socket.send(text);
    onWritten?.(text.length);
    if (result === nowWaiting) mustWait = true;
    // This only happens when the connection has ended. If it has not, the client must not go on without knowing.
    if (result === dropped) socket.terminate();
  }

  function keep(message: HubMessage) {
    if (message.op === "patch") return message.from === undefined ? keepPatch(message) : keepRequest(message);
    if (message.op === "emit") return keepEvent(message);
    // A reply holds the current data. A later change must come after it, and not be moved to a patch before it.
    openPatches.clear();
    queue.add({ type: "message", message });
  }

  function keepPatch({ address, data }: Patch) {
    const open = openPatches.get(address);
    if (open) {
      open.patch = withNextPatch(open.patch, data);
      return;
    }
    const waiting = { type: "patch", address, patch: { removals: undefined, latest: data } } as const satisfies Waiting;
    openPatches.set(address, waiting);
    queue.add(waiting);
  }

  /** The inputs are kept one by one, since each can have been set last by somebody else. The configuration is always sent as a whole. */
  function keepRequest(message: Patch) {
    const { inputs, config } = isRecord(message.data) ? message.data : {};
    for (const [name, value] of Object.entries(isRecord(inputs) ? inputs : {})) keepLatest(`${message.address}:inputs.${name}`, { ...message, data: { inputs: { [name]: value } } });
    if (config !== undefined) keepLatest(`${message.address}:config`, { ...message, data: { config } });
  }

  function keepLatest(part: string, message: Patch) {
    const overtaken = requests.get(part);
    if (overtaken) queue.delete(overtaken);
    const waiting = { type: "request", part, message } as const;
    requests.set(part, waiting);
    queue.add(waiting);
  }

  function keepEvent(message: Event) {
    const waiting = { type: "event", message } as const;
    const sameAddress = eventsByAddress.getOrInsertComputed(message.address, () => ({ events: new Set(), lost: 0 }));
    queue.add(waiting);
    sameAddress.events.add(waiting);
    if (sameAddress.events.size <= mostWaitingEvents) return;
    const [oldest] = sameAddress.events;
    sameAddress.events.delete(oldest!);
    queue.delete(oldest!);
    sameAddress.lost++;
  }

  /** The messages that something waiting has become. */
  function messagesOf(waiting: Waiting): HubMessage[] {
    switch (waiting.type) {
      case "message":
        return [waiting.message];
      case "patch": {
        const { address, patch } = waiting;
        if (openPatches.get(address) === waiting) openPatches.delete(address);
        return [patch.removals, patch.latest].filter((data) => data !== undefined).map((data) => ({ op: "patch", address, data }));
      }
      case "request":
        requests.delete(waiting.part);
        return [waiting.message];
      case "event": {
        const { address } = waiting.message;
        const sameAddress = eventsByAddress.get(address)!;
        const { lost } = sameAddress;
        sameAddress.lost = 0;
        sameAddress.events.delete(waiting);
        if (sameAddress.events.size === 0) eventsByAddress.delete(address);
        return lost > 0 ? [{ op: "lost", address, count: lost }, waiting.message] : [waiting.message];
      }
    }
  }

  return {
    send(message) {
      if (mustWait) keep(message);
      else sendNow(message);
    },
    resume() {
      mustWait = false;
      for (const waiting of queue) {
        queue.delete(waiting);
        // What belongs together is sent together, also when the client has to wait again in between.
        for (const message of messagesOf(waiting)) sendNow(message);
        if (mustWait) return;
      }
    },
    finish(message) {
      queue.clear();
      openPatches.clear();
      requests.clear();
      eventsByAddress.clear();
      sendNow(message);
    },
  };
}
