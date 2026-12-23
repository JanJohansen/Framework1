import type { CoreDb } from "@f1/core-db";
import {
  applyPatch,
  F1Error,
  frameworkName,
  isQueryId,
  isRecord,
  outputIn,
  ownerOf,
  parseAddress,
  protocolVersions,
  readPath,
  type ClientMessage,
  type CloseReason,
  type ErrorData,
  type HubMessage,
  type LiveObject,
  type ObjectChange,
  type Reply,
} from "@f1/protocol";
import { createClients } from "./clients.ts";
import { isFromOwnPage } from "./origin.ts";
import { createOwnerRequests } from "./owner-requests.ts";
import { readMessage } from "./read-message.ts";
import { createSubscriptions } from "./subscriptions.ts";

export interface HubOptions {
  coreDb: CoreDb;
  /** Whether other computers can connect, and not only programs on this one. */
  isOpenToNetwork?: boolean;
  /** 0 picks a free port. */
  port: number;
  /** Answers requests that are not for a WebSocket, so that the web page can have the same address as the hub. */
  respond?(request: Request): Response | Promise<Response>;
  /** Lets in every client under any name. Only for tests. */
  approveAll?: boolean;
}

export interface SubscriptionCount {
  /** How many clients subscribe to exactly this address. Each connection counts as one. */
  clients: number;
  /** Whether the owner has been asked for the output that the address leads to. */
  ownerAsked: boolean;
}

/**
 * The hub accepts connections from clients that a user has approved, carries their messages, and sends
 * each change to those who subscribe to it. Objects are kept by the Core DB it is given. `startHub` starts
 * it, and `stop` closes all connections.
 */
export interface Hub {
  /** The address for programs on the same computer. */
  readonly url: string;
  /** Creates or replaces an object that F1 itself owns. */
  announce(id: string, data: object): Promise<void>;
  /** Lets in an installed plugin with this name and secret. To be called at once, before a client can ask for the name. */
  admitPlugin(name: string, secret: string): void;
  subscriptions(address: string): SubscriptionCount;
  stop(): Promise<void>;
}

interface Connection {
  /** The name of the client, once it has been welcomed. */
  name?: string;
  /** The version of the protocol, once the client has said hello. */
  protocol: number;
  refused: boolean;
}

type Socket = Bun.ServerWebSocket<Connection>;

export function startHub({ coreDb, isOpenToNetwork = false, port, respond = expectWebSocket, approveAll = false }: HubOptions): Hub {
  const subscriptions = createSubscriptions<Socket>();
  const ownerRequests = createOwnerRequests<Socket>({
    subscribe: (owner, request, address) => send(owner, { op: "subscribe", request, address }),
    unsubscribe: (owner, address) => send(owner, { op: "unsubscribe", address }),
  });

  const clients = createClients<Socket>({
    coreDb,
    approveAll,
    set: async (id, data) => applied(id, await coreDb.set({ id, data, from: frameworkName })),
    patch: async (id, data) => applied(id, await coreDb.patch({ id, data, from: frameworkName })),
    welcome(socket, name) {
      socket.data.name = name;
      send(socket, { op: "welcome", protocol: socket.data.protocol, time: Date.now() });
    },
  });

  // Messages from all clients are handled one at a time. A subscriber then never misses a change
  // that comes between reading the object and registering the subscription.
  let work = clients.prepare();
  let hasStopped = false;
  function inOrder(step: () => void | Promise<void>) {
    // A failure here must not stop the messages after it.
    work = work.then(() => (hasStopped ? undefined : step())).catch(console.error);
  }

  const server = Bun.serve<Connection>({
    hostname: isOpenToNetwork ? "0.0.0.0" : "127.0.0.1",
    port,
    fetch(request, server) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return respond(request);
      if (!isFromOwnPage(request.headers)) return new Response("Only the page of Framework1 can connect", { status: 403 });
      if (server.upgrade(request, { data: { protocol: 0, refused: false } })) return;
      return expectWebSocket();
    },
    websocket: {
      message(socket, text) {
        inOrder(() => receive(socket, String(text)));
      },
      close(socket) {
        inOrder(() => removeClient(socket));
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
      if (socket.data.name === undefined) await greet(socket, message);
      else await handle(socket, socket.data.name, message);
    }
  }

  /** Handles everything from a client that has not been welcomed. */
  async function greet(socket: Socket, received: unknown) {
    try {
      const message = readMessage(received);
      if (clients.isWaiting(socket)) return await receiveWhileWaiting(socket, message);
      if (message.op !== "hello") throw new F1Error("invalid", "A client must say hello first");
      const common = protocolVersions.filter((version) => message.protocol.includes(version));
      if (common.length === 0) {
        const versions = `The client knows protocol ${message.protocol.join(", ")}, and the hub knows ${protocolVersions.join(", ")}`;
        sendError(socket, received, new F1Error("invalid", versions));
        return refuse(socket, "no-common-version");
      }
      socket.data.protocol = Math.max(...common);
      await clients.greet(socket, message);
      if (!clients.isWaiting(socket)) return;
      send(socket, { op: "waiting" });
      if (message.adminCode !== undefined) await clients.enterAdministratorCode(socket, message.adminCode);
    } catch (error) {
      sendError(socket, received, error);
      if (clients.isWaiting(socket)) return;
      refuse(socket, error instanceof F1Error && error.code === "not-allowed" ? "name-taken" : "invalid-hello");
    }
  }

  async function receiveWhileWaiting(socket: Socket, message: ClientMessage) {
    if (message.op !== "hello") throw new F1Error("not-allowed", "The client can do nothing until a user has approved it");
    if (message.adminCode === undefined) throw new F1Error("invalid", "The client is already waiting for approval");
    await clients.enterAdministratorCode(socket, message.adminCode);
  }

  function refuse(socket: Socket, reason: CloseReason) {
    socket.data.refused = true;
    send(socket, { op: "close", reason });
    socket.close(1008, reason);
  }

  async function handle(socket: Socket, client: string, received: unknown) {
    try {
      const message = readMessage(received);
      if (message.op === "reply") return await receiveReply(socket, message);
      if (message.op === "subscribe") return await subscribe(socket, message.request, message.address);
      const data = await carryOut(socket, client, message);
      if ("request" in message && message.request !== undefined) send(socket, { op: "reply", request: message.request, data });
    } catch (error) {
      sendError(socket, received, error);
    }
  }

  /** Returns the data for the reply. */
  async function carryOut(socket: Socket, client: string, message: Exclude<ClientMessage, { op: "subscribe" | "reply" }>): Promise<unknown> {
    switch (message.op) {
      case "hello":
        throw new F1Error("invalid", "The client has already said hello");
      case "get": {
        const data = await read(message.address);
        if (data === undefined) throw new F1Error("not-found", `"${message.address}" does not exist`);
        return data;
      }
      case "unsubscribe":
        subscriptions.remove(socket, message.address);
        await reviewNeeds(parseAddress(message.address).id);
        return null;
      case "set":
      case "patch": {
        const changes = await coreDb[message.op]({ id: message.address, data: message.data, from: client });
        if (message.op === "set") ownerRequests.announced(message.address, socket);
        await applied(message.address, changes);
        return null;
      }
      case "emit":
        await emit(client, message);
        return null;
    }
  }

  /**
   * Registers the subscription and replies with the current data. For an event or an on-demand state, the
   * reply waits until the owner has answered, but the messages from other clients do not.
   */
  async function subscribe(socket: Socket, request: number, address: string) {
    const { id, path } = parseAddress(address);
    // Fails for an address that cannot be subscribed to, before anything is registered.
    await coreDb.get(address);
    subscriptions.add(socket, address);
    await reviewNeeds(id);
    await ownerRequests.whenAnswered(id, outputIn(path), async () => {
      const data = await read(address);
      subscriptions.markAnswered(socket, address);
      send(socket, { op: "reply", request, data: data ?? null });
    });
  }

  async function receiveReply(socket: Socket, reply: Reply) {
    const requested = ownerRequests.requestedOutput(socket, reply.request);
    // The request may have been cancelled while the answer was on its way.
    if (!requested) return;
    const { id, output } = requested;
    try {
      if ("data" in reply && reply.data !== null && reply.data !== undefined) {
        ownerRequests.forgetHeld(id, output);
        const patch = { outputs: { [output]: reply.data } };
        await applied(id, await coreDb.patch({ id, data: patch, from: ownerOf(id) }));
      }
    } finally {
      // Those who wait get an answer also when the owner has sent something that is not accepted.
      await ownerRequests.finishAnswer(id, output);
    }
  }

  /** What the Core DB has, together with the on-demand value that the hub holds while somebody needs it. */
  async function read(address: string): Promise<unknown> {
    const { id, path } = parseAddress(address);
    const output = outputIn(path);
    const held = output === undefined ? undefined : ownerRequests.held(id, output);
    if (held === undefined) return coreDb.get(address);
    const stored = await coreDb.get(`${id}:outputs.${output}`);
    return readPath(applyPatch(stored, held), path.slice(2));
  }

  /** Tells everybody who should know about a write to an object that the Core DB has accepted. */
  async function applied(id: string, changes: ObjectChange[]) {
    for (const change of changes) {
      if (change.data === null) ownerRequests.removed(change.id);
      if (change.data !== undefined) subscriptions.distribute(change.id, change.data, sendPatch(change.id));
    }
    // An output may have become on demand, and its value is held only once the owner has been asked.
    await reviewOwnerRequests(id);
    for (const change of changes) {
      for (const [output, value] of Object.entries(change.onDemand ?? {})) {
        if (!ownerRequests.hold(change.id, output, value)) continue;
        subscriptions.distributeOnDemand(change.id, output, value, sendPatch(change.id));
      }
    }
  }

  function sendPatch(id: string) {
    return (socket: Socket, data: unknown) => send(socket, { op: "patch", address: id, data });
  }

  /** What is needed may have changed, because somebody has subscribed or left. */
  async function reviewNeeds(id: string) {
    if (!isQueryId(id)) return reviewOwnerRequests(id);
    await (subscriptions.has(id) ? coreDb.openQuery(id) : coreDb.closeQuery(id));
  }

  async function reviewOwnerRequests(id: string) {
    const wanted = subscriptions.outputsOf(id);
    const object = wanted.size > 0 ? await coreDb.get(id) : undefined;
    const described = object === undefined ? {} : await coreDb.describedOutputs(id);
    await ownerRequests.review(id, wanted, object as LiveObject | undefined, described);
  }

  /** The connection has ended, so it neither owns nor needs anything. */
  async function removeClient(socket: Socket) {
    await clients.leave(socket);
    await ownerRequests.ownerGone(socket);
    for (const id of subscriptions.removeAll(socket)) await reviewNeeds(id);
  }

  /** Sends an event to each client that subscribes to it. Nothing is kept. */
  async function emit(client: string, { address, data, ts }: Extract<ClientMessage, { op: "emit" }>) {
    const { id } = parseAddress(address);
    if ((await coreDb.get(id)) === undefined) throw new F1Error("not-found", `"${id}" does not exist`);
    if (client !== ownerOf(id)) throw new F1Error("not-allowed", `Only "${ownerOf(id)}" can send events from "${id}"`);
    const now = Date.now();
    const event: HubMessage = { op: "emit", address, data, ts: Math.min(ts ?? now, now), from: client };
    for (const subscriber of subscriptions.subscribersOf(address)) send(subscriber, event);
  }

  function send(socket: Socket, message: HubMessage) {
    socket.send(JSON.stringify(message));
  }

  /** Answers the request that failed. If there is no request number, the error says what it is about. */
  function sendError(socket: Socket, received: unknown, reason: unknown) {
    const { request, op, address } = isRecord(received) ? received : {};
    const error = errorData(reason);
    // The number in a reply was chosen by the hub, and could be mistaken for one of the client's own.
    if (typeof request === "number" && op !== "reply") return send(socket, { op: "reply", request, error });
    send(socket, {
      op: "error",
      about: typeof op === "string" ? op : undefined,
      address: typeof address === "string" ? address : undefined,
      error,
    });
  }

  return {
    url: `ws://127.0.0.1:${server.port}`,
    announce(id, data) {
      const { promise, resolve, reject } = Promise.withResolvers<void>();
      inOrder(() => coreDb.set({ id, data, from: frameworkName }).then((changes) => applied(id, changes)).then(resolve, reject));
      return promise;
    },
    admitPlugin: clients.admitPlugin,
    subscriptions(address) {
      const { id, path } = parseAddress(address);
      const output = outputIn(path);
      return {
        clients: subscriptions.subscribersOf(address).length,
        ownerAsked: output !== undefined && ownerRequests.isAsked(id, output),
      };
    },
    async stop() {
      await server.stop(true);
      await work;
      // The Core DB may be closed from now on.
      hasStopped = true;
    },
  };
}

function expectWebSocket(): Response {
  return new Response("Framework1 expects a WebSocket", { status: 426 });
}

function errorData(reason: unknown): ErrorData {
  if (reason instanceof F1Error) return { code: reason.code, message: reason.message };
  console.error(reason);
  return { code: "failed", message: "Something went wrong inside Framework1" };
}
