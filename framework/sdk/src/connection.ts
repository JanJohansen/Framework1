import { F1Error, protocolVersions, type ClientMessage, type EarlierHistory, type ErrorData, type HistoryPeriod, type HubMessage, type OpenedStream, type PlainRecord } from "@f1/protocol";
import type { ClientSettings } from "./client-settings.ts";

type Unnumbered<Message> = Message extends { op: "reply" } ? never : Message extends { request?: number } ? Omit<Message, "request"> : never;
export type Request = Unnumbered<ClientMessage>;

export interface ReplyHandler {
  resolve(data: unknown): void;
  reject(error: F1Error): void;
  /** Called instead of `reject` when the message has been sent and the connection is lost before the reply. */
  lost?(): void;
}

/** What messages to the hub are sent with. It is part of the `Connection`, and `decideLater` gives one that sends at once. */
export interface Sender {
  send(message: ClientMessage): void;
  /**
   * Sends the message with a request number. The handler is called directly when the reply arrives,
   * and therefore always before the next message is handled.
   */
  request(message: Request, handler: ReplyHandler): void;
}

/** `closed` is for good: the program has closed the connection, or F1 does not want it. */
export type ConnectionState = "connecting" | "waiting" | "connected" | "closed";

/**
 * The connection to the hub, shared by all scopes in a program. It numbers requests, finds the handler of
 * each reply, and passes everything else from the hub to the `ConnectionEvents` it was opened with.
 * Messages leave when the running code has finished, in the order they were given.
 *
 * It opens a new WebSocket by itself when one is lost or has gone silent. Until then, messages are dropped and requests fail
 * with `offline`. Whoever has something to repeat does so when `onReconnect` is called.
 */
export interface Connection extends Sender {
  readonly state: ConnectionState;
  /** What the clock of the hub shows, in milliseconds since 1970 in UTC, as far as it is known. The one here can be wrong. */
  now(): number;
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
  /** The client is new, refused or disabled, and nothing else happens until a user has approved or enabled it. */
  onWaiting(enterAdministratorCode: EnterAdministratorCode, isDisabled: boolean, isRefused: boolean): void;
  onPatch(id: string, data: unknown): void;
  /** Another client asks for something from an object that this client owns. */
  onRequest(id: string, data: unknown): void;
  /** Another client calls an object that this client owns. Returns the result, or fails with what the caller is told. */
  onCall(address: string, given: PlainRecord, from: string): Promise<unknown>;
  /** F1 asks what is known of an output that this client owns, from a time in which F1 did not record it. */
  onHistory(address: string, period: HistoryPeriod): Promise<EarlierHistory>;
  /** Somebody needs a stream from an output that this client owns, or has one for an input. Finished when it is connected. */
  onOpen(address: string, opened: OpenedStream): Promise<void>;
  onEmit(address: string, event: OutputEvent): void;
  /** The hub has dropped this many events, because the program read too slowly. They would have come before the next one. */
  onEventsLost(address: string, count: number): void;
  /** The hub needs an output of an object that this client owns. Returns the data for the reply. */
  onSubscribe(address: string): unknown;
  onUnsubscribe(address: string): void;
  /** Something failed that nobody waits for a reply to. */
  onError(error: F1Error, source: ErrorSource): void;
  /** The connection is lost, and the hub has forgotten everything that this client asked for. */
  onConnectionLost(): void;
  /** The connection is back after it was lost. */
  onReconnect(): void;
  /** There will be no more connection. The error says why, unless the program closed it itself. */
  onClosed(reason: F1Error | undefined): void;
  /** Called after everything else that the change leads to. */
  onState(state: ConnectionState): void;
}

/**
 * How often the program makes sure that the hub is still there, in milliseconds, and how many times in a
 * row it may have heard nothing. A network can disappear without the WebSocket being closed, and a browser
 * does not tell a page about the pings of the hub.
 */
const checkEvery = 5000;
const allowedSilentChecks = 3;

/** The pauses before each attempt to connect again, in milliseconds. The last one is used from then on. */
const pauses = [0, 1000, 2000, 4000, 5000];

/**
 * Finished when the hub has welcomed the client. Fails if that does not happen, and connects again by
 * itself only after it has. `code` is what the user recognises the client by until it is approved.
 */
export async function openConnection({ url, ...client }: ClientSettings & { code: string }, events: ConnectionEvents): Promise<Connection> {
  const hello = { op: "hello", protocol: protocolVersions, ...client } as const;
  const firstWelcome = Promise.withResolvers<Connection>();
  const requests = new Map<number, ReplyHandler>();
  let state: ConnectionState = "connecting";
  let socket: WebSocket | undefined;
  let lastRequest = 0;
  let hasBeenWelcomed = false;
  let failedAttempts = 0;
  /** How much the clock of the hub is ahead of the one here, in milliseconds. */
  let clockError = 0;
  let nextAttempt: ReturnType<typeof setTimeout> | undefined;
  let checking: ReturnType<typeof setInterval> | undefined;
  /** How many checks there have been since something last arrived. */
  let silentChecks = 0;
  /** What the hub said was wrong with the client, just before it closes the connection. */
  let refusal: F1Error | undefined;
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
        run(() => {
          if (state === "connected") socket!.send(text);
        });
      },
      request(message, handler) {
        const request = ++lastRequest;
        const text = JSON.stringify({ ...message, request });
        run(() => {
          if (state !== "connected") return handler.reject(noConnection());
          requests.set(request, handler);
          socket!.send(text);
        });
      },
    };
  }

  const atOnce = createSender((step) => step());
  const connection: Connection = {
    ...createSender(whenCodeHasFinished),
    get state() {
      return state;
    },
    now: () => Date.now() + clockError,
    decideLater(decide) {
      whenCodeHasFinished(() => decide(atOnce));
    },
    close() {
      emptyOutbox();
      end();
    },
  };

  const enterAdministratorCode: EnterAdministratorCode = async (adminCode) => {
    if (state === "connected") return;
    if (state !== "waiting") throw noConnection();
    const entered = Promise.withResolvers<void>();
    enteredCodes.push(entered);
    socket!.send(JSON.stringify({ ...hello, adminCode }));
    return entered.promise;
  };

  function open() {
    const opened = openSocket(url);
    socket = opened;
    refusal = undefined;
    silentChecks = 0;
    checking = setInterval(checkHub, checkEvery);
    opened.onopen = () => opened.send(JSON.stringify(hello));
    opened.onmessage = (event) => {
      silentChecks = 0;
      const received = JSON.parse(event.data) as HubMessage | HubMessage[];
      for (const message of Array.isArray(received) ? received : [received]) {
        // What an earlier message led to may have ended the connection.
        if (socket === opened) receive(message);
      }
    };
    opened.onclose = () => {
      if (socket === opened) lose();
    };
  }

  /** Also gives up an attempt to connect that gets no answer. */
  function checkHub() {
    if (silentChecks >= allowedSilentChecks) {
      const silent = socket;
      lose();
      silent?.close();
      return;
    }
    // As long as other messages arrive, there is no need to ask.
    const canAsk = state === "connected" || state === "waiting";
    if (silentChecks > 0 && canAsk) socket!.send(JSON.stringify({ op: "ping", request: ++lastRequest }));
    silentChecks++;
  }

  function lose() {
    clearInterval(checking);
    socket = undefined;
    if (!hasBeenWelcomed) return giveUp(refusal ?? new F1Error("offline", `Could not connect to ${url}`));
    nextAttempt = setTimeout(open, pauses[Math.min(failedAttempts++, pauses.length - 1)]);
    const wasAlreadyLost = state === "connecting";
    state = "connecting";
    failRequests();
    if (wasAlreadyLost) return;
    events.onConnectionLost();
    events.onState(state);
  }

  /** Before the first welcome, nobody has got the connection yet, so there is nobody else to tell. */
  function giveUp(reason: F1Error) {
    clearInterval(checking);
    state = "closed";
    failRequests();
    firstWelcome.reject(reason);
  }

  /** For good. The hub gives a reason, and the program itself does not. */
  function end(reason?: F1Error) {
    if (state === "closed") return;
    clearTimeout(nextAttempt);
    clearInterval(checking);
    state = "closed";
    const closing = socket;
    socket = undefined;
    closing?.close();
    events.onClosed(reason);
    failRequests();
    events.onState(state);
  }

  function failRequests() {
    for (const entered of enteredCodes.splice(0)) entered.reject(noConnection());
    const handlers = [...requests.values()];
    requests.clear();
    for (const { lost, reject } of handlers) {
      if (lost) lost();
      else reject(noConnection());
    }
  }

  function welcome(serverTime: number) {
    clockError = serverTime - Date.now();
    state = "connected";
    failedAttempts = 0;
    for (const entered of enteredCodes.splice(0)) entered.resolve();
    if (hasBeenWelcomed) events.onReconnect();
    hasBeenWelcomed = true;
    firstWelcome.resolve(connection);
    events.onState(state);
  }

  function receive(message: HubMessage) {
    switch (message.op) {
      case "waiting":
        state = "waiting";
        events.onState(state);
        return events.onWaiting(enterAdministratorCode, message.disabled === true, message.refused === true);
      case "welcome":
        return welcome(message.time);
      case "reply": {
        const handler = requests.get(message.request);
        requests.delete(message.request);
        if ("error" in message) return handler?.reject(toF1Error(message.error));
        return handler?.resolve(message.data);
      }
      case "patch":
        if (message.from !== undefined) return events.onRequest(message.address, message.data);
        return events.onPatch(message.address, message.data);
      case "call":
        return void answerLater(message.request, () => events.onCall(message.address, message.data, message.from));
      case "history":
        return void answerLater(message.request, () => events.onHistory(message.address, { from: message.from, to: message.to }));
      case "open":
        return void answerLater(message.request, () => events.onOpen(message.address, { format: message.format, stream: message.stream }));
      case "emit":
        return events.onEmit(message.address, { data: message.data, ts: message.ts, from: message.from });
      case "lost":
        return events.onEventsLost(message.address, message.count);
      case "subscribe":
        return answer(message.request, message.address);
      case "unsubscribe":
        return events.onUnsubscribe(message.address);
      case "error": {
        const { about, address } = message;
        const error = toF1Error(message.error);
        if (state === "connected") return events.onError(error, { about, address });
        // The hub answers the codes in the order they were entered.
        const entered = enteredCodes.shift();
        if (entered) entered.reject(error);
        else refusal = error;
        return;
      }
      case "close": {
        const reason = refusal ?? new F1Error("conflict", `Another connection with the name "${client.name}" has taken over`);
        return hasBeenWelcomed ? end(reason) : giveUp(reason);
      }
    }
  }

  function answer(request: number, address: string) {
    try {
      connection.send({ op: "reply", request, data: events.onSubscribe(address) ?? null });
    } catch (error) {
      connection.send({ op: "reply", request, error: errorData(error) });
    }
  }

  async function answerLater(request: number, carryOut: () => Promise<unknown>) {
    const asked = socket;
    /** After the connection has been lost, the number can mean something else, and nobody waits for the answer. */
    const reply = (answer: { data: unknown } | { error: ErrorData }) => {
      if (socket === asked) connection.send({ op: "reply", request, ...answer });
    };
    try {
      // Fails here too when the result cannot be sent as JSON.
      reply({ data: (await carryOut()) ?? null });
    } catch (error) {
      reply({ error: errorData(error) });
    }
  }

  open();
  return firstWelcome.promise;
}

function openSocket(url: string): WebSocket {
  try {
    return new WebSocket(url);
  } catch {
    throw new F1Error("invalid", `"${url}" is not the address of a hub. It looks like "ws://localhost:1234"`);
  }
}

function errorData(error: unknown): ErrorData {
  if (error instanceof F1Error) return { code: error.code, message: error.message };
  return { code: "failed", message: error instanceof Error ? error.message : String(error) };
}

function toF1Error({ code, message }: ErrorData): F1Error {
  return new F1Error(code, message);
}

function noConnection(): F1Error {
  return new F1Error("offline", "There is no connection to Framework1");
}
