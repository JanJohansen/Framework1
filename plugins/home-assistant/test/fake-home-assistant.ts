/** The state of a made-up entity. Times are in seconds since 1970, as in Home Assistant. */
export interface FakeEntity {
  state: string;
  attributes?: Record<string, unknown>;
  changed?: number;
  updated?: number;
}

/** What differs in an entity after a change. */
export interface FakeChange {
  state?: string;
  attributes?: Record<string, unknown>;
  removedAttributes?: string[];
  changed?: number;
  updated?: number;
}

export interface FakeHome {
  entities: Record<string, FakeEntity>;
  /** The three lists, with only the fields that a test needs. */
  registry?: Record<string, unknown>[];
  devices?: Record<string, unknown>[];
  areas?: Record<string, unknown>[];
}

/**
 * A small Home Assistant with made-up entities, which speaks the messages described in
 * `docs/research/home-assistant.md`. Give its address and token to the plugin, change the entities, and
 * look at what has arrived at the other end.
 */
export interface FakeHomeAssistant {
  readonly address: string;
  readonly token: string;
  /** The type of every message that has been received. */
  readonly received: string[];
  add(entityId: string, entity: FakeEntity): void;
  change(entityId: string, change: FakeChange): void;
  remove(entityId: string): void;
  /** Answers every command from now on with this error. */
  failWith(message: string): void;
  disconnect(): void;
  stop(): Promise<void>;
}

interface FakeSocket {
  isAccepted: boolean;
  /** The number of the command that subscribed to the entities. */
  subscription?: number;
}

export function startFakeHomeAssistant({ entities, registry = [], devices = [], areas = [] }: FakeHome): FakeHomeAssistant {
  const token = "made-up-token-5f2a";
  const received: string[] = [];
  let failure: string | undefined;
  const sockets = new Set<Bun.ServerWebSocket<FakeSocket>>();
  const results: Record<string, unknown> = {
    "config/entity_registry/list": registry,
    "config/device_registry/list": devices,
    "config/area_registry/list": areas,
    subscribe_entities: null,
  };

  function sendEvent(event: object) {
    for (const socket of sockets) {
      const { subscription } = socket.data;
      if (subscription !== undefined) socket.send(JSON.stringify({ id: subscription, type: "event", event }));
    }
  }

  const server = Bun.serve<FakeSocket>({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request, server) {
      const isApi = new URL(request.url).pathname === "/api/websocket";
      if (isApi && server.upgrade(request, { data: { isAccepted: false } })) return;
      return new Response("Not found", { status: 404 });
    },
    websocket: {
      open(socket) {
        sockets.add(socket);
        socket.send(JSON.stringify({ type: "auth_required", ha_version: "2026.12.3" }));
      },
      close(socket) {
        sockets.delete(socket);
      },
      message(socket, text) {
        const { id, type, access_token } = JSON.parse(String(text));
        received.push(type);
        const answer = (message: object) => void socket.send(JSON.stringify(message));
        if (!socket.data.isAccepted) {
          if (type === "auth" && access_token === token) {
            socket.data.isAccepted = true;
            return answer({ type: "auth_ok", ha_version: "2026.12.3" });
          }
          answer({ type: "auth_invalid", message: `Invalid access token: ${access_token}` });
          return socket.close();
        }
        const isKnown = Object.hasOwn(results, type);
        if (failure !== undefined || !isKnown) {
          return answer({ id, type: "result", success: false, error: { code: "unknown_error", message: failure ?? "Unknown command" } });
        }
        answer({ id, type: "result", success: true, result: results[type] });
        if (type !== "subscribe_entities") return;
        socket.data.subscription = id;
        const added = Object.entries(entities).map(([entityId, entity]) => [entityId, compressed(entity)]);
        answer({ id, type: "event", event: { a: Object.fromEntries(added) } });
      },
    },
  });

  return {
    address: `http://127.0.0.1:${server.port}`,
    token,
    received,
    add: (entityId, entity) => sendEvent({ a: { [entityId]: compressed(entity) } }),
    change(entityId, { removedAttributes, ...change }) {
      const removed = removedAttributes && { "-": { a: removedAttributes } };
      sendEvent({ c: { [entityId]: { "+": compressed(change), ...removed } } });
    },
    remove: (entityId) => sendEvent({ r: [entityId] }),
    failWith(message) {
      failure = message;
    },
    disconnect() {
      for (const socket of sockets) socket.close();
    },
    async stop() {
      await server.stop(true);
    },
  };
}

/** The short form that Home Assistant uses. What is undefined is left out of the message. */
function compressed({ state, attributes, changed, updated }: Partial<FakeEntity>): object {
  return { s: state, a: attributes, c: "made-up-context", lc: changed, lu: updated };
}
