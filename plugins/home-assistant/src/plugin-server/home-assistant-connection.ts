import type { Settings } from "./settings.ts";

/**
 * Everything that the plugin may ask of Home Assistant. A token gives all the rights of its user, so this
 * list is what guarantees that the plugin only reads.
 */
const readCommands: ReadonlySet<string> = new Set([
  "config/entity_registry/list",
  "config/device_registry/list",
  "config/area_registry/list",
  "subscribe_entities",
]);

/**
 * The connection to Home Assistant, and the only place that sends anything to it. `command` asks for
 * something once. If the command subscribes, `onEvent` gets what comes later. Errors never contain the
 * token.
 */
export interface HomeAssistantConnection {
  command(type: string, onEvent?: (event: unknown) => void): Promise<unknown>;
  close(): void;
}

export interface ConnectionOptions extends Settings {
  /** The connection has ended without `close` being called. */
  onEnd(reason: string): void;
}

/** The fields of a message from Home Assistant that are used here. */
interface Message {
  id?: number;
  type: string;
  success?: boolean;
  result?: unknown;
  event?: unknown;
  error?: { code: string; message: string };
}

/** Finished when Home Assistant has accepted the token. */
export function connectToHomeAssistant({ address, token, onEnd }: ConnectionOptions): Promise<HomeAssistantConnection> {
  const url = webSocketAddress(address);
  const socket = new WebSocket(url);
  const accepted = Promise.withResolvers<HomeAssistantConnection>();
  const waiting = new Map<number, PromiseWithResolvers<unknown>>();
  const listeners = new Map<number, (event: unknown) => void>();
  let lastId = 0;
  let isAccepted = false;
  let isClosed = false;

  const connection: HomeAssistantConnection = {
    async command(type, onEvent) {
      if (!readCommands.has(type)) throw new Error(`"${type}" was not sent, because the plugin only reads from Home Assistant`);
      if (socket.readyState !== WebSocket.OPEN) throw new Error("The connection to Home Assistant has ended");
      const id = ++lastId;
      if (onEvent) listeners.set(id, onEvent);
      const answer = Promise.withResolvers<unknown>();
      waiting.set(id, answer);
      socket.send(JSON.stringify({ id, type }));
      return answer.promise;
    },
    close() {
      isClosed = true;
      socket.close();
    },
  };

  socket.onmessage = ({ data }) => receive(JSON.parse(String(data)) as Message);
  socket.onclose = () => {
    const reason = isAccepted ? "The connection to Home Assistant has ended" : `No answer from ${url.host}`;
    accepted.reject(new Error(reason));
    for (const { reject } of waiting.values()) reject(new Error(reason));
    waiting.clear();
    if (isAccepted && !isClosed) onEnd(reason);
  };

  function receive(message: Message) {
    switch (message.type) {
      case "auth_required":
        return socket.send(JSON.stringify({ type: "auth", access_token: token }));
      case "auth_ok":
        isAccepted = true;
        return accepted.resolve(connection);
      case "auth_invalid":
        return accepted.reject(new Error("Home Assistant did not accept the token in HOME_ASSISTANT_TOKEN"));
      case "event":
        return listeners.get(message.id!)?.(message.event);
      case "result": {
        const answer = waiting.get(message.id!);
        waiting.delete(message.id!);
        if (message.success) return answer?.resolve(message.result);
        const text = `${message.error?.code}: ${message.error?.message}`.replaceAll(token, "<token>");
        return answer?.reject(new Error(`Home Assistant refused a command. ${text}`));
      }
    }
  }

  return accepted.promise;
}

/** The error does not repeat the address, since the token may have been put there by mistake. */
function webSocketAddress(address: string): URL {
  const url = URL.canParse(address) ? new URL(address) : undefined;
  if (url?.protocol !== "http:" && url?.protocol !== "https:") {
    throw new Error('HOME_ASSISTANT_ADDRESS is not an address. It looks like "http://homeassistant.local:8123"');
  }
  const { pathname, host, protocol } = url;
  return new URL(`${protocol === "https:" ? "wss" : "ws"}://${host}${pathname.replace(/\/+$/, "")}/api/websocket`);
}
