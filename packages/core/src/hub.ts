import type { CoreDb } from "@f1/core-db";
import {
  F1Error,
  isRecord,
  protocolVersions,
  type ClientMessage,
  type CloseReason,
  type ErrorData,
  type HubMessage,
  type ObjectChange,
} from "@f1/protocol";
import { readMessage } from "./read-message.ts";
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
  /** The name of the client, once it has been welcomed. */
  name?: string;
  refused: boolean;
}

type Socket = Bun.ServerWebSocket<Connection>;

export function startHub({ coreDb, hostname, port }: HubOptions): Hub {
  const subscriptions = createSubscriptions<Socket>();

  // Messages from all clients are handled one at a time. A subscriber then never misses a change
  // that comes between reading the object and registering the subscription.
  let work = Promise.resolve();
  function inOrder(step: () => void | Promise<void>) {
    // A failure here must not stop the messages after it.
    work = work.then(step).catch(console.error);
  }

  const server = Bun.serve<Connection>({
    hostname,
    port,
    fetch(request, server) {
      if (server.upgrade(request, { data: { refused: false } })) return;
      return new Response("Framework1 expects a WebSocket", { status: 426 });
    },
    websocket: {
      message(socket, text) {
        inOrder(() => receive(socket, String(text)));
      },
      close(socket) {
        inOrder(() => subscriptions.removeAll(socket));
      },
    },
  });

  async function receive(socket: Socket, text: string) {
    let received: unknown;
    try {
      received = JSON.parse(text);
    } catch {
      return sendError(socket, undefined, new F1Error("invalid", "The message is not JSON"));
    }
    for (const message of Array.isArray(received) ? received : [received]) {
      if (socket.data.refused) return;
      if (socket.data.name === undefined) greet(socket, message);
      else await handle(socket, socket.data.name, message);
    }
  }

  function greet(socket: Socket, received: unknown) {
    try {
      const message = readMessage(received);
      if (message.op !== "hello") throw new F1Error("invalid", "A client must say hello first");
      const common = protocolVersions.filter((version) => message.protocol.includes(version));
      if (common.length === 0) {
        const versions = `The client knows protocol ${message.protocol.join(", ")}, and the hub knows ${protocolVersions.join(", ")}`;
        sendError(socket, received, new F1Error("invalid", versions));
        return refuse(socket, "no-common-version");
      }
      socket.data.name = message.name;
      send(socket, { op: "welcome", protocol: Math.max(...common), time: Date.now() });
    } catch (error) {
      sendError(socket, received, error);
      refuse(socket, "invalid-hello");
    }
  }

  function refuse(socket: Socket, reason: CloseReason) {
    socket.data.refused = true;
    send(socket, { op: "close", reason });
    socket.close(1008, reason);
  }

  async function handle(socket: Socket, client: string, received: unknown) {
    try {
      const message = readMessage(received);
      const data = await dataForReply(socket, client, message);
      if ("request" in message && message.request !== undefined) send(socket, { op: "reply", request: message.request, data });
    } catch (error) {
      sendError(socket, received, error);
    }
  }

  async function dataForReply(socket: Socket, client: string, message: ClientMessage): Promise<unknown> {
    switch (message.op) {
      case "hello":
        throw new F1Error("invalid", "The client has already said hello");
      case "get": {
        const data = await coreDb.get(message.address);
        if (data === undefined) throw new F1Error("not-found", `"${message.address}" does not exist`);
        return data;
      }
      case "subscribe": {
        const data = await coreDb.get(message.address);
        subscriptions.add(socket, message.address);
        return data ?? null;
      }
      case "unsubscribe":
        subscriptions.remove(socket, message.address);
        return null;
      case "set":
      case "patch":
        distribute(await coreDb[message.op]({ id: message.address, data: message.data, from: client }));
        return null;
    }
  }

  function distribute(changes: ObjectChange[]) {
    for (const change of changes) {
      subscriptions.distribute(change, (socket, data) => send(socket, { op: "patch", address: change.id, data }));
    }
  }

  function send(socket: Socket, message: HubMessage) {
    socket.send(JSON.stringify(message));
  }

  /** Answers the request that failed. If there is no request number, the error says what it is about. */
  function sendError(socket: Socket, received: unknown, reason: unknown) {
    const { request, op, address } = isRecord(received) ? received : {};
    const error = errorData(reason);
    if (typeof request === "number") return send(socket, { op: "reply", request, error });
    send(socket, {
      op: "error",
      about: typeof op === "string" ? op : undefined,
      address: typeof address === "string" ? address : undefined,
      error,
    });
  }

  return {
    url: `ws://${server.hostname}:${server.port}`,
    async stop() {
      await server.stop(true);
      await work;
    },
  };
}

function errorData(reason: unknown): ErrorData {
  if (reason instanceof F1Error) return { code: reason.code, message: reason.message };
  console.error(reason);
  return { code: "failed", message: "Something went wrong inside Framework1" };
}
