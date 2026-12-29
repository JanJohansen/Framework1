/** A client without the SDK, for tests of the messages themselves. */
export interface RawClient {
  send(message: unknown): void;
  sendText(text: string): void;
  /** The next message from the hub that has not been read yet. */
  next(): Promise<unknown>;
  /** Finished when the hub has closed the connection. */
  readonly closed: Promise<void>;
  close(): void;
}

/** With an `origin`, it connects as a page of a browser from that address does. */
export async function openRawClient(url: string, origin?: string): Promise<RawClient> {
  const socket = new WebSocket(url, { headers: origin === undefined ? {} : { origin } });
  const received: unknown[] = [];
  const waiting: ((message: unknown) => void)[] = [];
  const opened = Promise.withResolvers<void>();
  const closed = Promise.withResolvers<void>();
  socket.onopen = () => opened.resolve();
  socket.onclose = () => closed.resolve();
  socket.onmessage = (event) => {
    const message: unknown = JSON.parse(event.data);
    const reader = waiting.shift();
    if (reader) reader(message);
    else received.push(message);
  };
  await opened.promise;

  return {
    send: (message) => socket.send(JSON.stringify(message)),
    sendText: (text) => socket.send(text),
    next: () => (received.length > 0 ? Promise.resolve(received.shift()) : new Promise((resolve) => waiting.push(resolve))),
    closed: closed.promise,
    close: () => socket.close(),
  };
}

export async function connectRawClient(url: string, name: string, secret?: string): Promise<RawClient> {
  const client = await openRawClient(url);
  client.send({ op: "hello", protocol: [1], name, secret });
  await client.next();
  return client;
}
