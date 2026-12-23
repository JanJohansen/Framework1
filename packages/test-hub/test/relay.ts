export interface Relay {
  readonly url: string;
  /** What the clients have sent since the last time this was called, without the questions from `settle`. */
  takeSent(): unknown[];
  stop(): Promise<void>;
}

/** Stands between clients and the hub and writes down what the clients send, for tests of what is not sent. */
export async function startRelay(hubUrl: string): Promise<Relay> {
  let sent: unknown[] = [];
  const server = Bun.serve<{ hub: WebSocket }>({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request, server) {
      const hub = new WebSocket(hubUrl);
      await new Promise((resolve) => (hub.onopen = resolve));
      return server.upgrade(request, { data: { hub } }) ? undefined : new Response();
    },
    websocket: {
      open(socket) {
        socket.data.hub.onmessage = (event) => socket.send(event.data);
      },
      message(socket, text) {
        const message = JSON.parse(String(text));
        if (message.address !== "nobody/nothing") sent.push(message);
        socket.data.hub.send(String(text));
      },
      close(socket) {
        socket.data.hub.close();
      },
    },
  });

  return {
    url: `ws://127.0.0.1:${server.port}`,
    takeSent() {
      const taken = sent;
      sent = [];
      return taken;
    },
    async stop() {
      await server.stop(true);
    },
  };
}
