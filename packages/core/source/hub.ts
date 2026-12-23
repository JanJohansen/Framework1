import type { CoreDb } from "@f1/core-db";
import { protocolVersions, type ClientMessage, type HubMessage } from "@f1/protocol";

export interface HubOptions {
  coreDb: CoreDb;
  hostname: string;
  /** 0 picks a free port. */
  port: number;
}

export interface Hub {
  readonly url: string;
  stop(): Promise<void>;
}

interface Connection {
  name?: string;
}

export function startHub({ coreDb, hostname, port }: HubOptions): Hub {
  // Everything happens in one order, so that nothing can change between two steps of one message.
  let work = Promise.resolve();

  const server = Bun.serve<Connection>({
    hostname,
    port,
    fetch(request, server) {
      if (server.upgrade(request, { data: {} })) return;
      return new Response("Framework1 expects a WebSocket", { status: 426 });
    },
    websocket: {
      message(socket, text) {
        work = work.then(() => receive(socket, JSON.parse(String(text))));
      },
    },
  });

  function send(socket: Bun.ServerWebSocket<Connection>, message: HubMessage) {
    socket.send(JSON.stringify(message));
  }

  async function receive(socket: Bun.ServerWebSocket<Connection>, message: ClientMessage) {
    switch (message.op) {
      case "hello":
        socket.data.name = message.name;
        return send(socket, { op: "welcome", protocol: protocolVersions[0]!, time: Date.now() });
      case "get":
        return send(socket, { op: "reply", request: message.request, data: await coreDb.get(message.address) });
      case "set":
        return coreDb.set(message.address, message.data);
    }
  }

  return {
    url: `ws://${server.hostname}:${server.port}`,
    async stop() {
      await server.stop(true);
    },
  };
}
