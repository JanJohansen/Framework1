import type { CoreDb } from "@f1/core-db";
import { F1Error, protocolVersions, type ClientMessage, type ErrorData, type HubMessage, type ObjectChange } from "@f1/protocol";
import { createSubscriptions } from "./subscriptions.ts";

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

type Socket = Bun.ServerWebSocket<Connection>;

export function startHub({ coreDb, hostname, port }: HubOptions): Hub {
  // Everything happens in one order, so that nothing can change between two steps of one message.
  let work = Promise.resolve();
  const subscriptions = createSubscriptions<Socket>();

  const server = Bun.serve<Connection>({
    hostname,
    port,
    fetch(request, server) {
      if (server.upgrade(request, { data: {} })) return;
      return new Response("Framework1 expects a WebSocket", { status: 426 });
    },
    websocket: {
      message(socket, text) {
        const message = JSON.parse(String(text));
        work = work.then(() => receive(socket, message)).catch((error) => sendError(socket, message, error));
      },
      close(socket) {
        work = work.then(() => subscriptions.removeAll(socket));
      },
    },
  });

  function send(socket: Socket, message: HubMessage) {
    socket.send(JSON.stringify(message));
  }

  function distribute(changes: ObjectChange[]) {
    for (const change of changes) {
      subscriptions.distribute(change, (socket, data) => send(socket, { op: "patch", address: change.id, data }));
    }
  }

  function sendError(socket: Socket, message: ClientMessage, reason: unknown) {
    const error = errorData(reason);
    if ("request" in message && message.request !== undefined) send(socket, { op: "reply", request: message.request, error });
    else send(socket, { op: "error", about: message.op, error });
  }

  async function receive(socket: Socket, message: ClientMessage) {
    switch (message.op) {
      case "hello":
        socket.data.name = message.name;
        return send(socket, { op: "welcome", protocol: protocolVersions[0]!, time: Date.now() });
      case "get": {
        const data = await coreDb.get(message.address);
        if (data === undefined) throw new F1Error("not-found", `"${message.address}" does not exist`);
        return send(socket, { op: "reply", request: message.request, data });
      }
      case "subscribe": {
        const data = await coreDb.get(message.address);
        subscriptions.add(socket, message.address);
        return send(socket, { op: "reply", request: message.request, data: data ?? null });
      }
      case "unsubscribe":
        return subscriptions.remove(socket, message.address);
      case "set":
      case "patch":
        distribute(await coreDb[message.op]({ id: message.address, data: message.data }));
        if (message.request !== undefined) send(socket, { op: "reply", request: message.request, data: null });
        return;
    }
  }

  return {
    url: `ws://${server.hostname}:${server.port}`,
    async stop() {
      await server.stop(true);
    },
  };
}

function errorData(reason: unknown): ErrorData {
  if (!(reason instanceof F1Error)) throw reason;
  return { code: reason.code, message: reason.message };
}
