import { F1Error, protocolVersions, type ClientMessage, type ErrorData, type HubMessage } from "@f1/protocol";
import type { ClientSettings } from "./client-settings.ts";

type Unnumbered<Message> = Message extends { op: "reply" } ? never : Message extends { request?: number } ? Omit<Message, "request"> : never;
export type Request = Unnumbered<ClientMessage>;

export interface ReplyHandler {
  resolve(data: unknown): void;
  reject(error: F1Error): void;
}

export interface Sender {
  send(message: ClientMessage): void;
  /**
   * Sends the message with a request number. The handler is called directly when the reply arrives,
   * and therefore always before the next message is handled.
   */
  request(message: Request, handler: ReplyHandler): void;
}

/**
 * The WebSocket to the hub, shared by all scopes in a program. It numbers requests, finds the handler of
 * each reply, and passes everything else from the hub to the `ConnectionEvents` it was opened with.
 * Messages leave when the running code has finished, in the order they were given.
 */
export interface Connection extends Sender {
  /** Waits until the running code has finished to decide what to send, but keeps the place in the order. */
  decideLater(decide: (sender: Sender) => void): void;
  close(): void;
}

/** Something that has happened, as told by an output. */
export interface OutputEvent {
  data: unknown;
  /** Milliseconds since 1970 in UTC, when it happened. */
  ts: number;
  /** The name of the client that sent it. */
  from: string;
}

/** What failed: the operation, and the address it was meant for. */
export interface ErrorSource {
  about: string | undefined;
  address: string | undefined;
}

/** Sends the administrator code. Fails if it is not valid, and another one can then be entered. */
export type EnterAdministratorCode = (administratorCode: string) => Promise<void>;

export interface ConnectionEvents {
  /** The client is new, and nothing else happens until a user has approved it. */
  onWaiting(enterAdministratorCode: EnterAdministratorCode): void;
  onPatch(id: string, data: unknown): void;
  onEmit(address: string, event: OutputEvent): void;
  /** The hub needs an output of an object that this client owns. Returns the data for the reply. */
  onSubscribe(address: string): unknown;
  onUnsubscribe(address: string): void;
  /** Something failed that nobody waits for a reply to. */
  onError(error: F1Error, source: ErrorSource): void;
  /** Nothing can be sent or received any longer. */
  onEnd(): void;
}

/** Finished when the hub has welcomed the client. `code` is what the user recognises it by until then. */
export async function openConnection({ url, ...client }: ClientSettings & { code: string }, events: ConnectionEvents): Promise<Connection> {
  const socket = openSocket(url);
  const welcomed = Promise.withResolvers<Connection>();
  const requests = new Map<number, ReplyHandler>();
  let lastRequest = 0;
  let isWelcomed = false;
  /** The administrator codes that the hub has not answered yet. */
  let enteredCodes: PromiseWithResolvers<void>[] = [];
  let outbox: (() => void)[] = [];

  function whenCodeHasFinished(step: () => void) {
    if (outbox.length === 0) queueMicrotask(emptyOutbox);
    outbox.push(step);
  }

  function emptyOutbox() {
    const steps = outbox;
    outbox = [];
    for (const step of steps) step();
  }

  /** The message is written down at once, since the author may change the data afterwards. */
  function createSender(run: (step: () => void) => void): Sender {
    return {
      send(message) {
        const text = JSON.stringify(message);
        run(() => socket.send(text));
      },
      request(message, handler) {
        const request = ++lastRequest;
        const text = JSON.stringify({ ...message, request });
        run(() => {
          if (socket.readyState !== WebSocket.OPEN) return handler.reject(connectionEnded());
          requests.set(request, handler);
          socket.send(text);
        });
      },
    };
  }

  const atOnce = createSender((step) => step());
  const connection: Connection = {
    ...createSender(whenCodeHasFinished),
    decideLater(decide) {
      whenCodeHasFinished(() => decide(atOnce));
    },
    close() {
      emptyOutbox();
      socket.close();
    },
  };

  const hello = { op: "hello", protocol: protocolVersions, ...client } as const;
  const enterAdministratorCode: EnterAdministratorCode = async (adminCode) => {
    if (isWelcomed) return;
    if (socket.readyState !== WebSocket.OPEN) throw connectionEnded();
    const entered = Promise.withResolvers<void>();
    enteredCodes.push(entered);
    atOnce.send({ ...hello, adminCode });
    return entered.promise;
  };

  socket.onopen = () => atOnce.send(hello);
  socket.onmessage = (event) => {
    const received = JSON.parse(event.data) as HubMessage | HubMessage[];
    for (const message of Array.isArray(received) ? received : [received]) receive(message);
  };
  socket.onclose = () => {
    welcomed.reject(new F1Error("offline", `Could not connect to ${url}`));
    for (const entered of enteredCodes) entered.reject(connectionEnded());
    for (const handler of requests.values()) handler.reject(connectionEnded());
    requests.clear();
    events.onEnd();
  };

  function receive(message: HubMessage) {
    switch (message.op) {
      case "waiting":
        return events.onWaiting(enterAdministratorCode);
      case "welcome":
        isWelcomed = true;
        for (const entered of enteredCodes) entered.resolve();
        enteredCodes = [];
        return welcomed.resolve(connection);
      case "reply": {
        const handler = requests.get(message.request);
        requests.delete(message.request);
        if ("error" in message) return handler?.reject(toF1Error(message.error));
        return handler?.resolve(message.data);
      }
      case "patch":
        return events.onPatch(message.address, message.data);
      case "emit":
        return events.onEmit(message.address, { data: message.data, ts: message.ts, from: message.from });
      case "subscribe":
        return answer(message.request, message.address);
      case "unsubscribe":
        return events.onUnsubscribe(message.address);
      case "error": {
        const { about, address } = message;
        const error = toF1Error(message.error);
        // The hub answers the codes in the order they were entered.
        const entered = enteredCodes.shift();
        if (entered) return entered.reject(error);
        if (!isWelcomed) return welcomed.reject(error);
        return events.onError(error, { about, address });
      }
    }
  }

  function answer(request: number, address: string) {
    try {
      connection.send({ op: "reply", request, data: events.onSubscribe(address) ?? null });
    } catch (error) {
      const { code, message } = error instanceof F1Error ? error : new F1Error("failed", String(error));
      connection.send({ op: "reply", request, error: { code, message } });
    }
  }

  return welcomed.promise;
}

function openSocket(url: string): WebSocket {
  try {
    return new WebSocket(url);
  } catch {
    throw new F1Error("invalid", `"${url}" is not the address of a hub. It looks like "ws://localhost:1234"`);
  }
}

function toF1Error({ code, message }: ErrorData): F1Error {
  return new F1Error(code, message);
}

function connectionEnded(): F1Error {
  return new F1Error("offline", "The connection to Framework1 has ended");
}
