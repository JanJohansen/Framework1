export interface Relay {
  readonly url: string;
  /** What the clients have sent since the last time this was called, without the questions from `settle`. */
  takeSent(): unknown[];
  /** Cuts all connections, as a network fault does. New ones can be made at once. */
  disconnect(): void;
  /** The same, and new connections have to wait until `leadTo` is called. */
  holdBack(): void;
  /** The same, and new connections are refused until `leadTo` is called. */
  refuse(): void;
  /** The connections there are now stay open, but nothing gets through any more. New ones work. */
  freeze(): void;
  /** From now on, clients reach this hub. Another one than before is as if F1 had been restarted. */
  leadTo(hubUrl: string): void;
  /** Sends something to all clients as if it came from the hub. */
  sendToClients(message: object): void;
  stop(): Promise<void>;
}

/** Stands between clients and the hub. It writes down what the clients send, and can cut their connections. */
export async function startRelay(firstHubUrl: string): Promise<Relay> {
  /** `undefined` while connections are refused, and a promise that is not finished while they are held back. */
  let hubUrl: Promise<string | undefined> = Promise.resolve(firstHubUrl);
  let release = (_: string) => {};
  let sent: unknown[] = [];
  const sockets = new Set<Bun.ServerWebSocket<{ hub: WebSocket }>>();
  const frozen = new WeakSet<object>();
  const server = Bun.serve<{ hub: WebSocket }>({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request, server) {
      const reachable = await hubUrl;
      if (reachable === undefined) return new Response("Not reachable", { status: 503 });
      const hub = new WebSocket(reachable);
      await new Promise((resolve) => (hub.onopen = resolve));
      return server.upgrade(request, { data: { hub } }) ? undefined : new Response();
    },
    websocket: {
      open(socket) {
        sockets.add(socket);
        socket.data.hub.onmessage = (event) => void (frozen.has(socket) || socket.send(event.data));
        socket.data.hub.onclose = () => socket.close();
      },
      message(socket, text) {
        if (frozen.has(socket)) return;
        const message = JSON.parse(String(text));
        if (message.address !== "nobody/nothing") sent.push(message);
        socket.data.hub.send(String(text));
      },
      close(socket) {
        sockets.delete(socket);
        socket.data.hub.close();
      },
    },
  });

  function disconnect() {
    for (const socket of [...sockets]) socket.terminate();
  }

  return {
    url: `ws://127.0.0.1:${server.port}`,
    takeSent() {
      const taken = sent;
      sent = [];
      return taken;
    },
    disconnect,
    holdBack() {
      const held = Promise.withResolvers<string>();
      hubUrl = held.promise;
      release = held.resolve;
      disconnect();
    },
    refuse() {
      hubUrl = Promise.resolve(undefined);
      disconnect();
    },
    freeze() {
      for (const socket of sockets) frozen.add(socket);
    },
    leadTo(url) {
      release(url);
      hubUrl = Promise.resolve(url);
    },
    sendToClients(message) {
      for (const socket of sockets) socket.send(JSON.stringify(message));
    },
    async stop() {
      await server.stop(true);
    },
  };
}
