import { F1Error, protocolVersions, type ClientMessage, type ErrorData, type HubMessage } from "@f1/protocol";

type Unnumbered<Message> = Message extends { request?: number } ? Omit<Message, "request"> : never;
export type Request = Unnumbered<ClientMessage>;

export interface ReplyHandler {
  resolve(data: unknown): void;
  reject(error: F1Error): void;
}

export interface Connection {
  send(message: ClientMessage): void;
  /**
   * Sends the message with a request number. The handler is called directly when the reply arrives,
   * and therefore always before the next message is handled.
   */
  request(message: Request, handler: ReplyHandler): void;
  close(): void;
}

/** What failed: the operation, and the address it was meant for. */
export interface ErrorSource {
  about: string | undefined;
  address: string | undefined;
}

export interface ConnectionEvents {
  onPatch(id: string, data: unknown): void;
  /** Something failed that nobody waits for a reply to. */
  onError(error: F1Error, source: ErrorSource): void;
}

/** Finished when the hub has welcomed the client. */
export async function openConnection(url: string, name: string, events: ConnectionEvents): Promise<Connection> {
  const socket = openSocket(url);
  const welcomed = Promise.withResolvers<Connection>();
  const requests = new Map<number, ReplyHandler>();
  let lastRequest = 0;
  let isWelcomed = false;

  const connection: Connection = {
    send(message) {
      socket.send(JSON.stringify(message));
    },
    request(message, handler) {
      if (socket.readyState !== WebSocket.OPEN) return handler.reject(connectionEnded());
      const request = ++lastRequest;
      requests.set(request, handler);
      connection.send({ ...message, request } as ClientMessage);
    },
    close() {
      socket.close();
    },
  };

  socket.onopen = () => connection.send({ op: "hello", protocol: protocolVersions, name });
  socket.onmessage = (event) => {
    const received = JSON.parse(event.data) as HubMessage | HubMessage[];
    for (const message of Array.isArray(received) ? received : [received]) receive(message);
  };
  socket.onclose = () => {
    welcomed.reject(new F1Error("offline", `Could not connect to ${url}`));
    for (const handler of requests.values()) handler.reject(connectionEnded());
    requests.clear();
  };

  function receive(message: HubMessage) {
    switch (message.op) {
      case "welcome":
        isWelcomed = true;
        return welcomed.resolve(connection);
      case "reply": {
        const handler = requests.get(message.request);
        requests.delete(message.request);
        if ("error" in message) return handler?.reject(toF1Error(message.error));
        return handler?.resolve(message.data);
      }
      case "patch":
        return events.onPatch(message.address, message.data);
      case "error": {
        const { about, address } = message;
        const error = toF1Error(message.error);
        if (!isWelcomed) return welcomed.reject(error);
        return events.onError(error, { about, address });
      }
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
