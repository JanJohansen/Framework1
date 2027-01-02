import { F1Error, readPiece, type ErrorData, type StreamFormat } from "@f1/protocol";

/** How long somebody has to connect after getting an address, in milliseconds. */
const connectWithin = 10_000;
/** How many bytes wait for a receiver that must get everything, or that has not connected yet. */
const mostWaiting = 64 * 1024 * 1024;
/** What `send` of a WebSocket in Bun returns when the data has to wait. */
const nowWaiting = -1;
/** What the addresses begin with. It is below that of the hub, so that whatever passes the hub on passes the streams on too. */
export const streamPath = "/f1/stream/";

/** What a stream needs of a WebSocket. */
export interface StreamSocket {
  send(data: Uint8Array): number;
  close(code?: number, reason?: string): void;
}

/** What streams need from the hub. `Client` is a connection of a client. */
export interface StreamsOptions<Client> {
  /** Asks the owner of an object to connect to `stream`. `answer` gets what went wrong, or nothing when the owner is ready. */
  askOwner(owner: Client, address: string, format: StreamFormat, stream: string, answer: (error?: ErrorData) => void): void;
}

/** Somebody that is to connect, or has connected, to receive. */
interface Receiver<Client> {
  readonly key: string;
  readonly client: Client;
  readonly closed: (reason: string) => void;
  socket?: StreamSocket;
  timer?: ReturnType<typeof setTimeout>;
  /** What came before it was connected, or while a stream that must be complete had to wait. */
  waiting: Uint8Array[];
  waitingBytes: number;
  /** Whether it reads too slowly right now. */
  mustWait: boolean;
  /** Whether it has got a piece that it could start with, and nothing has been left out since. */
  hasStarted: boolean;
  /** The end of a part, which is told also to a receiver that has missed what came before. */
  owedEnd?: Uint8Array;
}

/** One source and all that receive the same from it. */
interface Channel<Client> {
  readonly address: string;
  readonly format: StreamFormat;
  /** Under which it is shared. `undefined` for a sender to an input, which nobody shares. */
  readonly shared: string | undefined;
  readonly sourceKey: string;
  readonly sourceClient: Client;
  source?: StreamSocket;
  timer?: ReturnType<typeof setTimeout>;
  startData?: Uint8Array;
  readonly receivers: Set<Receiver<Client>>;
  /** Finished when the source is ready. Fails if it cannot be. */
  readonly ready: Promise<void>;
  isClosed: boolean;
}

/** A stream that a client has asked for. */
export interface OpenStream<Client> {
  readonly client: Client;
  /** Of the output or the input. */
  readonly address: string;
  readonly isSender: boolean;
  end(): void;
}

/** What the definition of an input says about who can send to it. */
export interface InputOptions {
  readonly severalSenders?: boolean | undefined;
}

/**
 * Carries streams between connections that have nothing else in them, so that a video cannot delay a light switch. Nothing in here
 * waits for the ordinary messages, and they do not wait for it. Get one with `createStreams`.
 *
 * Each end gets an address that nobody can guess, which works once. A source that has several receivers of the same format sends once.
 */
export interface Streams<Client> {
  /** Somebody receives from an output. Finished when the source is ready, with the address to connect to. */
  receive(client: Client, owner: Client, address: string, format: StreamFormat): Promise<string>;
  /** Somebody sends to an input. Finished when the owner is ready. Fails with `busy` when another one sends to it, unless it accepts several. */
  send(client: Client, owner: Client, address: string, format: StreamFormat, options?: InputOptions): Promise<string>;
  /** Carries from an output to an input. Finished when both owners are ready, with what ends it. `closed` is told when it has ended by itself. */
  connect(from: { owner: Client; address: string }, to: { owner: Client; address: string } & InputOptions, format: StreamFormat, closed: () => void): Promise<() => void>;
  /** What clients receive and send now, without what links carry. `end` ends it for that client alone. */
  open(): OpenStream<Client>[];
  /** Ends all streams of a client that has gone. */
  clientGone(client: Client): void;
  /** A WebSocket has connected to an address that begins with `streamPath`. Returns `false` if it leads nowhere. */
  opened(key: string, socket: StreamSocket): boolean;
  received(key: string, piece: Uint8Array): void;
  /** The WebSocket can take more. */
  drained(key: string): void;
  closed(key: string): void;
  stop(): void;
}

export function createStreams<Client>({ askOwner }: StreamsOptions<Client>): Streams<Client> {
  const channels = new Set<Channel<Client>>();
  const shared = new Map<string, Channel<Client>>();
  const sources = new Map<string, Channel<Client>>();
  const receivers = new Map<string, { channel: Channel<Client>; receiver: Receiver<Client> }>();
  /** The inputs that somebody sends to, and that accept only one sender. */
  const taken = new Set<string>();
  /** Those of links, which are not anybody's own. */
  const ofLinks = new Set<Receiver<Client>>();

  const createKey = () => crypto.getRandomValues(new Uint8Array(32)).toHex();

  /** Fails if the owner cannot do it. */
  function ask(owner: Client, address: string, format: StreamFormat, key: string): Promise<void> {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    askOwner(owner, address, format, streamPath + key, (error) => (error ? reject(new F1Error(error.code, error.message)) : resolve()));
    return promise;
  }

  function createChannel(client: Client, address: string, format: StreamFormat, options: { sharedAs?: string; ready?: (key: string) => Promise<void> }): Channel<Client> {
    const sourceKey = createKey();
    const channel: Channel<Client> = {
      address,
      format,
      shared: options.sharedAs,
      sourceKey,
      sourceClient: client,
      receivers: new Set(),
      ready: options.ready?.(sourceKey) ?? Promise.resolve(),
      isClosed: false,
    };
    channels.add(channel);
    sources.set(sourceKey, channel);
    if (channel.shared !== undefined) shared.set(channel.shared, channel);
    return channel;
  }

  function closeChannel(channel: Channel<Client>, reason: string) {
    if (channel.isClosed) return;
    channel.isClosed = true;
    channels.delete(channel);
    sources.delete(channel.sourceKey);
    if (channel.shared !== undefined) shared.delete(channel.shared);
    clearTimeout(channel.timer);
    channel.source?.close(1000, reason);
    for (const receiver of [...channel.receivers]) endReceiver(channel, receiver, reason);
  }

  /** One that is to get everything still gets what waits, since the source may have finished. So does one that has not connected yet, since a short sound can be over before that. */
  function endReceiver(channel: Channel<Client>, receiver: Receiver<Client>, reason: string) {
    if (!channel.receivers.delete(receiver)) return;
    const finish = () => {
      receivers.delete(receiver.key);
      clearTimeout(receiver.timer);
      receiver.socket?.close(1000, reason);
      receiver.closed(reason);
    };
    if (channel.isClosed && receiver.waiting.length > 0 && (channel.format.complete === true || !receiver.socket)) lastOnes.set(receiver.key, finish);
    else finish();
    if (channel.receivers.size === 0) closeChannel(channel, "Nobody receives it any more");
  }
  /** What ends the receivers that get the last of a stream whose source has gone, by their keys. */
  const lastOnes = new Map<string, () => void>();

  function addReceiver(channel: Channel<Client>, client: Client, closed: (reason: string) => void = () => {}): Receiver<Client> {
    const receiver: Receiver<Client> = { key: createKey(), client, closed, waiting: [], waitingBytes: 0, mustWait: false, hasStarted: false };
    channel.receivers.add(receiver);
    receivers.set(receiver.key, { channel, receiver });
    return receiver;
  }

  /** Ends it if nobody connects in time. */
  function expectReceiver(channel: Channel<Client>, receiver: Receiver<Client>) {
    if (receiver.socket) return;
    receiver.timer = setTimeout(() => {
      lastOnes.get(receiver.key)?.();
      lastOnes.delete(receiver.key);
      endReceiver(channel, receiver, "Nobody connected");
    }, connectWithin);
  }

  function sharedChannel(owner: Client, address: string, format: StreamFormat): Channel<Client> {
    const sharedAs = `${address} ${JSON.stringify(Object.entries(format).sort(([first], [second]) => (first < second ? -1 : 1)))}`;
    const existing = shared.get(sharedAs);
    if (existing?.sourceClient === owner) return existing;
    if (existing) closeChannel(existing, "The source is another one now");
    return createChannel(owner, address, format, { sharedAs, ready: (key) => ask(owner, address, format, key) });
  }

  /** Keeps other senders away from an input, until what it returns is called. One that accepts several is never taken. */
  function take(address: string, { severalSenders }: InputOptions): () => void {
    if (severalSenders) return () => {};
    if (taken.has(address)) throw new F1Error("busy", `Somebody else is already sending to "${address}"`);
    taken.add(address);
    return () => void taken.delete(address);
  }

  function give(channel: Channel<Client>, receiver: Receiver<Client>, piece: Uint8Array) {
    const mark = readPiece(piece)!;
    const isComplete = channel.format.complete === true;
    if (!receiver.socket || (receiver.mustWait && isComplete)) return keep(channel, receiver, piece);
    if (receiver.mustWait) {
      receiver.hasStarted = false;
      if (mark.isEnd) receiver.owedEnd = writeEnd(piece);
      return;
    }
    // One that has not started gets the latest of it when it does.
    if (mark.isStartData) return receiver.hasStarted ? write(receiver, piece) : undefined;
    if (!receiver.hasStarted) {
      if (!mark.canStart) {
        if (mark.isEnd) write(receiver, writeEnd(piece));
        return;
      }
      receiver.hasStarted = true;
      if (channel.startData) write(receiver, channel.startData);
    }
    write(receiver, piece);
  }

  function write(receiver: Receiver<Client>, piece: Uint8Array) {
    if (receiver.socket!.send(piece) === nowWaiting) receiver.mustWait = true;
  }

  function keep(channel: Channel<Client>, receiver: Receiver<Client>, piece: Uint8Array) {
    receiver.waiting.push(piece);
    receiver.waitingBytes += piece.length;
    if (receiver.waitingBytes <= mostWaiting) return;
    receiver.waiting = [];
    endReceiver(channel, receiver, "It was read too slowly");
  }

  /** Gives a receiver what has waited, until it has to wait again. */
  function giveWaiting(channel: Channel<Client>, receiver: Receiver<Client>) {
    const waiting = receiver.waiting;
    receiver.waiting = [];
    receiver.waitingBytes = 0;
    for (const piece of waiting) give(channel, receiver, piece);
    if (receiver.waiting.length > 0) return;
    lastOnes.get(receiver.key)?.();
    lastOnes.delete(receiver.key);
  }

  return {
    async receive(client, owner, address, format) {
      const channel = sharedChannel(owner, address, format);
      // At once, so that the channel is not closed by another receiver that leaves meanwhile.
      const receiver = addReceiver(channel, client);
      try {
        await channel.ready;
      } catch (error) {
        closeChannel(channel, "The source could not start");
        throw error;
      }
      if (channel.isClosed && !receivers.has(receiver.key)) throw new F1Error("offline", `The source of "${address}" has gone`);
      expectReceiver(channel, receiver);
      return streamPath + receiver.key;
    },

    async send(client, owner, address, format, options = {}) {
      const release = take(address, options);
      const channel = createChannel(client, address, format, {});
      const receiver = addReceiver(channel, owner, release);
      try {
        await ask(owner, address, format, receiver.key);
      } catch (error) {
        closeChannel(channel, "The receiver could not start");
        throw error;
      }
      if (channel.isClosed) throw new F1Error("offline", `The receiver at "${address}" has gone`);
      channel.timer = setTimeout(() => closeChannel(channel, "Nobody connected"), connectWithin);
      return streamPath + channel.sourceKey;
    },

    async connect(from, to, format, closed) {
      const release = take(to.address, to);
      const channel = sharedChannel(from.owner, from.address, format);
      const receiver = addReceiver(channel, to.owner, () => {
        ofLinks.delete(receiver);
        release();
        closed();
      });
      ofLinks.add(receiver);
      try {
        await Promise.all([channel.ready.catch((error) => {
          closeChannel(channel, "The source could not start");
          throw error;
        }), ask(to.owner, to.address, format, receiver.key)]);
      } catch (error) {
        endReceiver(channel, receiver, "It could not start");
        throw error;
      }
      return () => endReceiver(channel, receiver, "The link has ended");
    },

    open() {
      const reason = "The role of the client does not allow it any more";
      return [...channels].flatMap((channel): OpenStream<Client>[] => {
        const { address, sourceClient } = channel;
        // One that nobody shares is from a client to an input.
        if (channel.shared === undefined) return [{ client: sourceClient, address, isSender: true, end: () => closeChannel(channel, reason) }];
        return [...channel.receivers].filter((receiver) => !ofLinks.has(receiver)).map((receiver) => ({ client: receiver.client, address, isSender: false, end: () => endReceiver(channel, receiver, reason) }));
      });
    },

    clientGone(client) {
      for (const channel of [...channels]) {
        if (channel.sourceClient === client) closeChannel(channel, "The source has gone");
        for (const receiver of [...channel.receivers]) if (receiver.client === client) endReceiver(channel, receiver, "The receiver has gone");
      }
    },

    opened(key, socket) {
      const channel = sources.get(key);
      if (channel) {
        if (channel.source) return false;
        channel.source = socket;
        clearTimeout(channel.timer);
        return true;
      }
      const found = receivers.get(key);
      if (!found || found.receiver.socket) return false;
      found.receiver.socket = socket;
      clearTimeout(found.receiver.timer);
      giveWaiting(found.channel, found.receiver);
      return true;
    },

    received(key, piece) {
      const channel = sources.get(key);
      const mark = channel && readPiece(piece);
      if (!mark) return;
      if (mark.isStartData) channel.startData = piece;
      for (const receiver of [...channel.receivers]) give(channel, receiver, piece);
    },

    drained(key) {
      const found = receivers.get(key);
      if (!found) return;
      const { receiver, channel } = found;
      receiver.mustWait = false;
      if (receiver.owedEnd) write(receiver, receiver.owedEnd);
      receiver.owedEnd = undefined;
      giveWaiting(channel, receiver);
    },

    closed(key) {
      const channel = sources.get(key);
      if (channel) return closeChannel(channel, "The source has ended it");
      const found = receivers.get(key);
      if (!found) return;
      lastOnes.get(key)?.();
      lastOnes.delete(key);
      endReceiver(found.channel, found.receiver, "The receiver has left");
    },

    stop() {
      for (const channel of [...channels]) closeChannel(channel, "Framework1 stops");
      for (const finish of lastOnes.values()) finish();
    },
  };
}

/** Only the end of a part, without content that the receiver has no use for. */
function writeEnd(piece: Uint8Array): Uint8Array {
  const end = piece.slice(0, 9);
  // Neither a place to start nor start data.
  end[0] = 4;
  return end;
}
