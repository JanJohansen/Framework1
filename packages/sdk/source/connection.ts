import { F1Error, protocolVersions, type ClientMessage, type HubMessage } from "@f1/protocol";

type WithoutRequest<Message> = Message extends { request?: number } ? Omit<Message, "request"> : never;
export type RequestMessage = WithoutRequest<ClientMessage>;

export interface Connection {
  send(message: ClientMessage): void;
  /** Sends the message with a request number, and returns the data of the reply. */
  request(message: RequestMessage): Promise<unknown>;
  close(): void;
}

export function openConnection(url: string, name: string): Promise<Connection> {
  const socket = new WebSocket(url);
  const requests = new Map<number, PromiseWithResolvers<unknown>>();
  let lastRequest = 0;

  const connection: Connection = {
    send(message) {
      socket.send(JSON.stringify(message));
    },
    request(message) {
      const request = ++lastRequest;
      const reply = Promise.withResolvers<unknown>();
      requests.set(request, reply);
      connection.send({ ...message, request } as ClientMessage);
      return reply.promise;
    },
    close() {
      socket.close();
    },
  };

  const { promise, resolve } = Promise.withResolvers<Connection>();
  socket.onopen = () => connection.send({ op: "hello", protocol: protocolVersions, name });
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data) as HubMessage;
    if (message.op === "welcome") resolve(connection);
    if (message.op === "reply") {
      const reply = requests.get(message.request);
      requests.delete(message.request);
      if ("error" in message) reply?.reject(new F1Error(message.error.code, message.error.message));
      else reply?.resolve(message.data);
    }
  };
  return promise;
}
