import { F1Error, protocolVersions, type ClientMessage, type HubMessage } from "@f1/protocol";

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

export interface ConnectionEvents {
  onPatch(id: string, data: unknown): void;
}

export function openConnection(url: string, name: string, events: ConnectionEvents): Promise<Connection> {
  const socket = new WebSocket(url);
  const requests = new Map<number, ReplyHandler>();
  let lastRequest = 0;

  const connection: Connection = {
    send(message) {
      socket.send(JSON.stringify(message));
    },
    request(message, handler) {
      const request = ++lastRequest;
      requests.set(request, handler);
      connection.send({ ...message, request } as ClientMessage);
    },
    close() {
      socket.close();
    },
  };

  const { promise, resolve } = Promise.withResolvers<Connection>();
  socket.onopen = () => connection.send({ op: "hello", protocol: protocolVersions, name });
  socket.onmessage = (event) => receive(JSON.parse(event.data) as HubMessage);

  function receive(message: HubMessage) {
    switch (message.op) {
      case "welcome":
        return resolve(connection);
      case "reply": {
        const handler = requests.get(message.request);
        requests.delete(message.request);
        if ("error" in message) return handler?.reject(new F1Error(message.error.code, message.error.message));
        return handler?.resolve(message.data);
      }
      case "patch":
        return events.onPatch(message.address, message.data);
    }
  }

  return promise;
}
