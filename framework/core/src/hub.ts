import { administratorParts, summaryOf, type CoreDb } from "@f1/core-db";
import {
  addressOfOutput,
  applyPatch,
  accessOfClient,
  callIn,
  chooseFormat,
  F1Error,
  formatsOf,
  frameworkName,
  isQueryId,
  isRecord,
  levelOfCall,
  outputIn,
  ownerOf,
  parseAddress,
  protocolVersions,
  queryId,
  readPath,
  writePiece,
  type ClientMessage,
  type CloseReason,
  type ErrorData,
  type HistoryPeriod,
  type HistoryRequest,
  type HubMessage,
  type InputDefinition,
  type LiveObject,
  type ObjectChange,
  type PlainRecord,
  type Reply,
} from "@f1/protocol";
import { createAccessControl, notFound, type AccessOfClient } from "./access.ts";
import { createClients, type WaitingReason } from "./clients.ts";
import { createHistoryObject, historyId } from "./history-object.ts";
import { createLinks, linkTypeObject } from "./links.ts";
import { logProblem } from "./log-problem.ts";
import { createOfflineObjects } from "./offline-objects.ts";
import { isFromOwnPage } from "./origin.ts";
import { createSenderFinder } from "./proxy.ts";
import { createOutbox, type Outbox } from "./outbox.ts";
import { createOwnerRequests } from "./owner-requests.ts";
import { answerOwnCall, type OwnCalls, type WriteNow } from "./own-calls.ts";
import { createOwnOnDemand } from "./own-on-demand.ts";
import { createRequestLog } from "./request-log.ts";
import { createTrafficCounter } from "./traffic.ts";
import { createPendingCalls, type PendingCall } from "./pending-calls.ts";
import { readMessage } from "./read-message.ts";
import { createRoles, rolesId, type AppAccess } from "./roles.ts";
import { createStreams, streamPath } from "./streams.ts";
import { createSubscriptions } from "./subscriptions.ts";

/** In milliseconds. Tests use shorter ones. */
export interface HubTimes {
  /** How long the objects of a client that has gone still look online, so that a quick restart is not visible. */
  offlineAfter: number;
  /**
   * How long objects that are not persistent are kept offline. Types that a client has stopped using are looked for
   * as often, and are removed when it is connected at two such moments in a row.
   */
  removedAfter: number;
  /** The time between two pings. A client that has not answered three of them is disconnected at the next. */
  pingEvery: number;
  /** How long F1 waits before it asks an owner about earlier history, and between two times that it looks for something to ask about. */
  historyAfter: number;
}

const usualTimes: HubTimes = { offlineAfter: 2000, removedAfter: 5 * 60_000, pingEvery: 10_000, historyAfter: 60_000 };
const allowedSilentPings = 3;

export interface HubOptions {
  coreDb: CoreDb;
  /** Whether other computers can connect, and not only programs on this one. */
  isOpenToNetwork?: boolean;
  /** Names that the page may be opened by, besides the IP address and the name of the computer. */
  names?: readonly string[];
  /** The name or the IP address of a proxy in front of F1, which is believed about where a client is. */
  proxy?: string;
  /** 0 picks a free port. */
  port: number;
  /**
   * Answers requests that are not for a WebSocket, so that the web page can have the same address as the hub. `undefined` when there is nothing at the address.
   * A connection without any traffic is closed after some seconds, unless `keepOpen` has been called for it.
   */
  respond?(request: Request, keepOpen: () => void): Response | Promise<Response> | undefined;
  /** Lets in every client under any name. Only for tests. */
  approveAll?: boolean;
  /** Shows a new administrator code to whoever has the computer, when a browser waits and no other can let it in. Without it, no code is made. */
  showAdministratorCode?(code: string): void;
  /**
   * Told when a browser has been approved as an administrator without a code, since no client was one, as on a new installation. Without it, the first browser waits like all
   * others.
   */
  onFirstBrowserApproved?(name: string, address: string): void;
  /** What the app decides about what clients may do. */
  access?: AppAccess;
  times?: Partial<HubTimes>;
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
  /** Changes an object that F1 itself owns. */
  patch(id: string, data: object): Promise<void>;
  /** Reads an object, or a part of it, as `get` of a client does. `undefined` if there is none. */
  get(address: string): Promise<unknown>;
  /** Answers the calls on an object that F1 itself owns, or on all whose IDs begin with a prefix, such as `plugin`. */
  answerCalls(idOrPrefix: string, calls: OwnCalls): void;
  /** Sends a stream from an output of an object that F1 itself owns, such as `f1/log:outputs.lines`. `open` is called for each receiver, and can send at once. No link can carry it. */
  answerStreams(address: string, open: (stream: OwnStream) => void): void;
  /** Does something when it is its turn among the messages, so that nothing comes in between. Finished when it is done, and never if the hub is stopped before. */
  inTurn(step: (write: WriteNow) => Promise<void>): Promise<void>;
  /** Calls `listener` each time an administrator has changed the configuration of an object, before the next message is handled. */
  onConfigured(listener: (id: string, write: WriteNow) => Promise<void>): void;
  /** Lets in an installed plugin with this name and secret. To be called at once, before a client can ask for the name. */
  admitPlugin(name: string, secret: string, contact?: PluginContact): void;
  /**
   * Sets what F1 itself says is wrong with an installed plugin. It comes first in the output `error`, followed by what the plugin says
   * from now on. What the plugin has said before is removed.
   */
  showPluginProblems(name: string, texts: readonly string[]): Promise<void>;
  /**
   * Removes the object of a plugin that is not used any more, its types, and those of its objects that are not saved. Its name is then free. What it has saved is
   * kept, and also what a user has set on its objects, unless `forgetsSaved` says otherwise. `keepsTypes` is for when there are other instances of the plugin.
   */
  forgetPlugin(name: string, options?: { forgetsSaved?: boolean; keepsTypes?: boolean }): Promise<void>;
  /** The names of the clients that became guests when F1 got roles. Empty when that was before this start. To be read when something has been announced. */
  readonly becameGuests: readonly string[];
  subscriptions(address: string): SubscriptionCount;
  stop(): Promise<void>;
}

/** What F1 itself sends to one receiver. */
export interface OwnStream {
  send(data: Uint8Array): void;
  /** Called when the receiver has gone. */
  onClosed(listener: () => void): void;
}

/** F1 itself, where a stream needs to know whose it is. */
const itself = { isFramework: true } as const;

/** What the hub needs to know about a plugin, and what it tells whoever has started it. */
export interface PluginContact {
  /** The plugin that it is an instance of, whose types it can define. Without it, that is what its own name says. */
  readonly plugin?: string;
  /** Called when a connection has been accepted or has ended, with how many the plugin has now. */
  connectionsChanged?(count: number): void;
  /** The plugin has been disconnected, because it did not answer the pings. */
  stoppedAnswering?(): void;
}

interface Connection {
  /** The name of the client, once it has been welcomed. */
  name?: string;
  /** The version of the protocol, once the client has said hello. */
  protocol: number;
  /** Whether the connection comes from a page of a browser, which says so in its `Origin`. Programs do not send one. */
  fromBrowser: boolean;
  /** Where on the network it comes from. */
  address: string;
  /** Whether the hub has ended the connection. What still arrives is ignored. */
  isEnded: boolean;
  /** How many pings have been sent since the client last showed that it reads. */
  silentPings: number;
  /** Only for a connection that carries a stream and nothing else: what its address ends with. */
  streamKey?: string;
  /** Everything to the client goes through this. */
  outbox?: Outbox;
}

type Socket = Bun.ServerWebSocket<Connection>;

/** What a client that is not let in is told when it asks for something. */
const whyNothing: Readonly<Record<WaitingReason, string>> = {
  new: "The client can do nothing until a user has approved it",
  refused: "The client has been refused, and can do nothing",
  disabled: "The client is disabled, and can do nothing",
};

export function startHub({ coreDb, isOpenToNetwork = false, names, proxy, port, respond, approveAll = false, showAdministratorCode, onFirstBrowserApproved, access: appAccess, times }: HubOptions): Hub {
  const findSender = createSenderFinder(proxy);
  const { offlineAfter, removedAfter, pingEvery, historyAfter } = { ...usualTimes, ...times };
  const sockets = new Set<Socket>();
  /** For each client that owns objects, the only one of its connections that does. */
  const owningConnections = new Map<string, Socket>();
  const pluginContacts = new Map<string, PluginContact>();
  /** What F1 itself says is wrong with a plugin, by its name. */
  const pluginProblems = new Map<string, readonly string[]>();
  const subscriptions = createSubscriptions<Socket>();
  /** The on-demand outputs that F1 computes for its own objects, which are kept only while somebody subscribes to them. */
  const ownOnDemand = createOwnOnDemand({
    computations: {
      client: {
        _subscriptions: (id) => addressesOfClient(clientNameOf(id)),
        _requests: (id) => requestLog.of(clientNameOf(id)),
        // Nothing for a client that is not connected, and the first rate only a second after somebody starts to follow it.
        _traffic(id) {
          // Asked for also while the client is away, so that its first rate when it is back is not about all of that time.
          const rate = traffic.perSecond(clientNameOf(id));
          return isConnected(clientNameOf(id)) ? (rate ?? null) : null;
        },
      },
      [frameworkName]: { _recorded: () => historyObject.list() },
    },
    publish: (id, output, value) => subscriptions.distributeOnDemand(id, output, value, sendPatch(id)),
    // Both cost something, so they run only while somebody follows them.
    started(id, output) {
      if (output === "_traffic") traffic.start(clientNameOf(id));
      if (output === "_recorded") historyObject.startList();
    },
    stopped(id, output) {
      if (output === "_traffic") traffic.stop(clientNameOf(id));
      if (output === "_recorded") historyObject.stopList();
    },
  });
  /** The inputs and calls that each client has used. They are noted all the time, also while nobody looks. */
  const requestLog = createRequestLog();
  /** The messages and bytes of each client, while somebody follows it. */
  const traffic = createTrafficCounter();
  const pendingCalls = createPendingCalls<Socket>();
  /** The clients that were connected when the types were last looked through. */
  let connectedBefore = new Set<string>();
  let lastRequest = 0;
  const configuredListeners: ((id: string, write: WriteNow) => Promise<void>)[] = [];
  /** One series for everything that owners are asked, since they answer all of it with the same form of reply. */
  const nextRequest = () => ++lastRequest;
  const ownerRequests = createOwnerRequests<Socket>({
    nextRequest,
    subscribe: (owner, request, address) => send(owner, { op: "subscribe", request, address }),
    unsubscribe: (owner, address) => send(owner, { op: "unsubscribe", address }),
  });

  const streams = createStreams<Socket | typeof itself>({
    askOwner(asked, address, format, stream, answer) {
      if (asked === itself) {
        answer();
        // The stream is known when this is finished.
        return queueMicrotask(() => sendOwn(stream.slice(streamPath.length), ownStreams.get(address)!));
      }
      const owner = asked as Socket;
      const request = nextRequest();
      pendingCalls.add(request, { owner, caller: undefined, address, answer: (reply) => answer("error" in reply ? reply.error : undefined) });
      send(owner, { op: "open", request, address, format, stream });
    },
  });

  /** Lets an output of F1 itself send to a receiver, as a client does from its own connection. */
  function sendOwn(key: string, open: (stream: OwnStream) => void) {
    const closed: (() => void)[] = [];
    const isThere = streams.opened(key, { send: () => 0, close: () => closed.forEach((listener) => listener()) });
    if (isThere) open({ send: (data) => streams.received(key, writePiece({ data, ts: Date.now(), canStart: true, isStartData: false, isEnd: false })), onClosed: (listener) => void closed.push(listener) });
  }

  /** What each client may do, from its role. Everything that a client asks for goes through it. */
  const access = createAccessControl({ coreDb, linkedFrom: (ids) => links.linkedFrom(ids) });
  const roles = createRoles({
    coreDb,
    app: appAccess,
    set: async (id, data) => applied(id, await coreDb.set({ id, data, from: frameworkName })),
    refusedObjects: access.refusedObjects,
  });

  const clients = createClients<Socket>({
    coreDb,
    approveAll,
    agents: appAccess?.agents,
    requireRole: roles.require,
    showAdministratorCode,
    onFirstBrowserApproved,
    set: async (id, data) => applied(id, await coreDb.set({ id, data, from: frameworkName })),
    patch: async (id, data, options) => applied(id, await coreDb.patch({ id, data, from: frameworkName, ...options })),
    welcome(socket, name) {
      socket.data.name = name;
      send(socket, { op: "welcome", protocol: socket.data.protocol, time: Date.now() });
    },
    async disconnect(socket) {
      // Without the message `close`, which would tell the client not to connect again.
      socket.data.isEnded = true;
      socket.close();
      // Now, and not when the socket has closed, so that a new connection cannot be mistaken for a part of the old.
      await removeClient(socket);
    },
    tellWaiting: sendWaiting,
    async removeObjects(name) {
      for (const id of Object.keys((await coreDb.get(queryId({ owner: name }))) as object)) {
        await applied(id, await coreDb.patch({ id, data: null, from: name }));
      }
    },
  });

  const historyObject = createHistoryObject({
    coreDb,
    set: async (id, data) => applied(id, await coreDb.set({ id, data, from: frameworkName })),
    patchLater: (id, data) => void write("patch", id, data).catch(logProblem),
    listIsReady: () => ownOnDemand.refresh(),
    askForHistory,
    fetchAfter: historyAfter,
  });

  /** By the address of the output. */
  const ownStreams = new Map<string, (stream: OwnStream) => void>();
  const ownCalls = new Map([
    ["client", clients.calls],
    ["role", roles.calls],
    [rolesId, roles.ownCalls],
    [historyId, historyObject.calls],
  ]);

  // Messages from all clients are handled one at a time. A subscriber then never misses a change
  // that comes between reading the object and registering the subscription.
  let work = roles.prepare().then(clients.prepare).then(access.prepare).then(historyObject.prepare).then(prepareLinks);
  let hasStopped = false;
  function inOrder(step: () => void | Promise<void>) {
    // A failure here must not stop the messages after it.
    work = work
      .then(() => (hasStopped ? undefined : step()))
      .catch(logProblem)
      .then(() => (hasStopped ? undefined : links.carry()))
      .catch(logProblem);
  }

  const links = createLinks({
    read,
    described: (id) => coreDb.describedPorts(id),
    isReachable: (id) => ownerRequests.ownerOf(id) !== undefined,
    whyRefused(client, object, needed) {
      try {
        access.require(client, object, needed);
      } catch (error) {
        return `"${client}", which made the link, may not do it. ${(error as Error).message}`;
      }
    },
    setInput: (from, id, input, value) => passOn(from, id, { inputs: { [input]: { value } } }),
    call(from, id, name, given, failed) {
      const owner = ownerRequests.ownerOf(id);
      if (!owner) throw new F1Error("offline", `"${ownerOf(id)}" is not connected`);
      passOnCall(owner, { from, address: `${id}:calls.${name}`, data: given, caller: undefined, answer: (reply) => "error" in reply && failed(reply.error.message) });
    },
    connectStream(from, to, { format, severalSenders }, closed) {
      const [source, target] = [from, to].map((address) => ownerRequests.ownerOf(parseAddress(address).id));
      if (!source || !target) throw new F1Error("offline", `"${ownerOf(source ? to : from)}" is not connected`);
      return streams.connect({ owner: source, address: from }, { owner: target, address: to, severalSenders }, format, closed);
    },
    show: async (id, outputs) => applied(id, await coreDb.patch({ id, data: { outputs }, from: frameworkName })),
    reviewNeeds: reviewOwnerRequests,
    inOrder,
  });

  async function prepareLinks() {
    await applied("type/link@1", await coreDb.set({ id: "type/link@1", data: linkTypeObject, from: frameworkName }));
    await links.prepare();
  }

  const server = Bun.serve<Connection>({
    hostname: isOpenToNetwork ? "0.0.0.0" : "127.0.0.1",
    port,
    // A backup of the history can be large. Nothing of what is sent is read unless somebody has asked for it.
    maxRequestBodySize: Number.MAX_SAFE_INTEGER,
    fetch(request, server) {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return respond?.(request, () => server.timeout(request, 0)) ?? expectWebSocket();
      if (!isFromOwnPage(request.headers, names)) return new Response("Only the page of Framework1 can connect", { status: 403 });
      const { pathname } = new URL(request.url);
      if (pathname.startsWith(streamPath)) {
        const data = { protocol: 0, isEnded: false, silentPings: 0, fromBrowser: false, address: "", streamKey: pathname.slice(streamPath.length) };
        return server.upgrade(request, { data }) ? undefined : expectWebSocket();
      }
      const fromBrowser = request.headers.get("origin") !== null;
      return findSender(request.headers, server.requestIP(request)?.address ?? "").then((address) =>
        server.upgrade(request, { data: { protocol: 0, isEnded: false, silentPings: 0, fromBrowser, address } }) ? undefined : expectWebSocket(),
      );
    },
    websocket: {
      // The hub sends its own pings, because Bun does not tell when a client has stopped answering.
      sendPings: false,
      idleTimeout: 0,
      open(socket) {
        const { streamKey } = socket.data;
        if (streamKey !== undefined) return streams.opened(streamKey, socket) ? undefined : socket.close(1008, "The address of the stream does not work, or not any more");
        sockets.add(socket);
        socket.data.outbox = createOutbox(socket, (bytes) => socket.data.name !== undefined && traffic.count(socket.data.name, "to", bytes));
      },
      drain(socket) {
        if (socket.data.streamKey !== undefined) return streams.drained(socket.data.streamKey);
        // It has read a lot, even if it has not come to the ping yet.
        socket.data.silentPings = 0;
        socket.data.outbox!.resume();
      },
      pong(socket) {
        socket.data.silentPings = 0;
      },
      message(socket, text) {
        const { streamKey } = socket.data;
        // At once and not in turn, since a stream has nothing to do with the messages.
        if (streamKey !== undefined) return typeof text === "string" ? undefined : streams.received(streamKey, text);
        // Not a sign that it reads. One that only sends would otherwise get replies without end.
        if (socket.data.name !== undefined) traffic.count(socket.data.name, "from", String(text).length);
        inOrder(() => receive(socket, String(text)));
      },
      close(socket) {
        if (socket.data.streamKey !== undefined) return streams.closed(socket.data.streamKey);
        sockets.delete(socket);
        inOrder(() => removeClient(socket));
      },
    },
  });

  const pinging = setInterval(() => {
    for (const socket of sockets) {
      const { name, silentPings } = socket.data;
      if (silentPings >= allowedSilentPings) {
        socket.terminate();
        if (name !== undefined) pluginContacts.get(name)?.stoppedAnswering?.();
      } else {
        socket.data.silentPings++;
        socket.ping();
      }
    }
  }, pingEvery);
  const reviewingTypes = setInterval(() => inOrder(removeUnusedTypes), removedAfter);

  const offlineObjects = createOfflineObjects({
    offlineAfter,
    removedAfter,
    markOffline: async (id) => applied(id, await coreDb.markOffline(id)),
    remove: async (id) => applied(id, await coreDb.removeOffline(id)),
    inOrder,
  });

  async function receive(socket: Socket, text: string) {
    if (socket.data.isEnded) return;
    let received: unknown;
    try {
      received = JSON.parse(text);
    } catch {
      return sendError(socket, undefined, new F1Error("invalid", "The message is not JSON"));
    }
    for (const message of Array.isArray(received) ? received : [received]) {
      if (socket.data.isEnded) return;
      if (socket.data.name === undefined) await greet(socket, message);
      else await handle(socket, socket.data.name, message);
    }
  }

  /** Handles everything from a client that has not been welcomed. */
  async function greet(socket: Socket, received: unknown) {
    try {
      const message = readMessage(received);
      if (clients.whyWaiting(socket)) return await receiveWhileWaiting(socket, message);
      if (message.op !== "hello") throw new F1Error("invalid", "A client must say hello first");
      const common = protocolVersions.filter((version) => message.protocol.includes(version));
      if (common.length === 0) {
        const versions = `The client knows protocol ${message.protocol.join(", ")}, and the hub knows ${protocolVersions.join(", ")}`;
        sendError(socket, received, new F1Error("invalid", versions));
        return end(socket, "no-common-version");
      }
      socket.data.protocol = Math.max(...common);
      await clients.greet(socket, message, { fromBrowser: socket.data.fromBrowser, address: socket.data.address });
      if (!clients.whyWaiting(socket)) return;
      sendWaiting(socket);
      if (message.adminCode !== undefined) await clients.enterAdministratorCode(socket, message.adminCode);
    } catch (error) {
      sendError(socket, received, error);
      if (clients.whyWaiting(socket)) return;
      end(socket, error instanceof F1Error && error.code === "not-allowed" ? "name-taken" : "invalid-hello");
    }
  }

  async function receiveWhileWaiting(socket: Socket, message: ClientMessage) {
    if (message.op === "ping") return send(socket, { op: "reply", request: message.request, data: null });
    if (message.op !== "hello") {
      throw new F1Error("not-allowed", whyNothing[clients.whyWaiting(socket)!]);
    }
    if (message.adminCode === undefined) throw new F1Error("invalid", "The client is already waiting");
    await clients.enterAdministratorCode(socket, message.adminCode);
  }

  function sendWaiting(socket: Socket) {
    const reason = clients.whyWaiting(socket);
    send(socket, { op: "waiting", ...(reason === "disabled" && { disabled: true }), ...(reason === "refused" && { refused: true }) });
  }

  function end(socket: Socket, reason: CloseReason) {
    socket.data.isEnded = true;
    socket.data.outbox!.finish({ op: "close", reason });
    socket.close(1008, reason);
  }

  async function handle(socket: Socket, client: string, received: unknown) {
    try {
      const message = readMessage(received);
      if (message.op === "reply") return await receiveReply(socket, message);
      if (message.op === "subscribe") return await subscribe(socket, message.request, message.address);
      if (message.op === "call") return await call(socket, client, message);
      if (message.op === "open") return await openStream(socket, client, message);
      if (message.op === "get" && message.history) {
        if (access.hidesObjects(client)) await requireReadable(client, parseAddress(message.address).id);
        return answerWithHistory(socket, message.request, message.address, message.history);
      }
      const data = await carryOut(socket, client, message);
      if ("request" in message && message.request !== undefined) send(socket, { op: "reply", request: message.request, data });
    } catch (error) {
      sendError(socket, received, error);
    }
  }

  /** Returns the data for the reply. */
  async function carryOut(socket: Socket, client: string, message: Exclude<ClientMessage, { op: "subscribe" | "call" | "open" | "reply" }>): Promise<unknown> {
    switch (message.op) {
      case "hello":
        throw new F1Error("invalid", "The client has already said hello");
      case "ping":
        return null;
      case "get": {
        if (access.hidesObjects(client) && !isQueryId(parseAddress(message.address).id)) await requireReadable(client, parseAddress(message.address).id);
        const data = await read(message.address);
        if (data === undefined) throw notFound(message.address);
        return matchesFor(client, message.address, data);
      }
      case "unsubscribe":
        subscriptions.remove(socket, message.address);
        await reviewNeeds(parseAddress(message.address).id);
        return null;
      case "set":
      case "patch": {
        if (ownerOf(message.address) !== client && access.hidesObjects(client) && (await coreDb.get(message.address)) !== undefined) await requireReadable(client, message.address);
        // Also by the owner, which has full access to its own objects.
        if (message.op === "patch" && isAdministratorPatch(message.data)) {
          await changeWhatIsDecided(client, message.address, message.data);
          return null;
        }
        if (message.op === "patch" && ownerOf(message.address) !== client && isRecord(message.data) && Object.hasOwn(message.data, "inputs")) {
          const object = (await coreDb.get(message.address)) as LiveObject | undefined;
          if (!object) throw notFound(message.address);
          await access.requireWithLinks(client, object, "use");
          await passOn(client, message.address, message.data);
          return null;
        }
        const hadConfig = message.op === "patch" && (await coreDb.configForOwner(message.address)) !== undefined;
        const changes = await coreDb[message.op]({ id: message.address, data: withPluginProblems(client, message.address, message.data), from: client, definesFor: pluginOf(client) });
        if (message.op === "set" && ownerOf(message.address) === client) await becomeOwner(socket, client, message.address);
        await applied(message.address, changes);
        if (message.op === "set") await links.announced(message.address);
        const isDescribedAgain = message.op === "set" || (isRecord(message.data) && (Object.hasOwn(message.data, "type") || Object.hasOwn(message.data, "definition")));
        if (isDescribedAgain && ownerOf(message.address) === client) await tellConfig(message.address, client, hadConfig);
        return null;
      }
      case "emit":
        await emit(client, message);
        return null;
    }
  }

  /** A plugin does not know what F1 says about it, and would otherwise remove that. */
  function withPluginProblems(client: string, id: string, data: unknown): unknown {
    const texts = pluginProblems.get(client) ?? [];
    const given = readPath(data, ["outputs", "error", "value"]);
    if (id !== `plugin/${client}` || texts.length === 0 || !Array.isArray(given)) return data;
    return applyPatch(data, { outputs: { error: { value: [...texts, ...given] } } });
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
    const client = socket.data.name!;
    if (access.hidesObjects(client) && !isQueryId(id)) {
      const object = (await coreDb.get(id)) as LiveObject | undefined;
      subscriptions.setHidden(socket, id, object !== undefined && !access.allows(client, object, "read"));
    }
    await reviewNeeds(id);
    await ownerRequests.whenAnswered(id, outputIn(path), async () => {
      const data = subscriptions.isHidden(socket, id) ? undefined : matchesFor(client, address, await read(address));
      subscriptions.markAnswered(socket, address);
      send(socket, { op: "reply", request, data: data ?? null });
    });
  }

  /** Fails as if the object did not exist when the client may not read it. Of one that is gone, there can be history, and nobody knows which rules it had. */
  async function requireReadable(client: string, id: string) {
    const object = (await coreDb.get(id)) as LiveObject | undefined;
    if (object ? !access.allows(client, object, "read") : ownerOf(id) !== client) throw notFound(id);
  }

  /** What a query gives, without what the client may not read. Everything else is given as it is. */
  function matchesFor(client: string, address: string, data: unknown): unknown {
    if (!access.hidesObjects(client) || !isQueryId(address)) return data;
    return Object.fromEntries(Object.entries(data as Record<string, LiveObject>).filter(([, object]) => access.allows(client, object, "read")));
  }

  /**
   * Answers with the history of an output. Everything that has been handled before the question is in the answer. It can take a while to
   * read, and the messages after it do not wait for that.
   */
  function answerWithHistory(socket: Socket, request: number, address: string, history: HistoryRequest) {
    coreDb.history(address, history).then(
      (data) => send(socket, { op: "reply", request, data }),
      (error: unknown) => send(socket, { op: "reply", request, error: errorData(error) }),
    );
  }

  /** Answers a call on an object of F1, and passes others on to the owner. The caller gets the reply when the owner has answered, and nobody else waits for that. */
  async function call(caller: Socket, client: string, { request, address, data }: Extract<ClientMessage, { op: "call" }>) {
    const { id, path } = parseAddress(address);
    const object = (await coreDb.get(id)) as LiveObject | undefined;
    if (!object || !access.allows(client, object, "read")) throw notFound(id);
    const name = callIn(path)!;
    if (ownerOf(id) === frameworkName) {
      const change = async (changes: object) => applied(id, await coreDb.patch({ id, data: changes, from: frameworkName }));
      const afterwards = await answerOwnCall(ownCalls, { id, call: name, given: data, client, role: access.of(client).role, change, write: writeNow }, (needed) => access.requireWithLinks(client, object, needed));
      requestLog.note(client, address);
      send(caller, { op: "reply", request, data: typeof afterwards === "object" ? afterwards.result : null });
      return typeof afterwards === "function" ? afterwards() : undefined;
    }
    const owner = ownerRequests.ownerOf(id);
    if (!owner) throw new F1Error("offline", `"${ownerOf(id)}" is not connected`);
    if (!Object.hasOwn(object.calls ?? {}, name)) throw new F1Error("not-found", `"${id}" has no call "${name}" right now`);
    await access.requireWithLinks(client, object, levelOfCall((await coreDb.describedPorts(id)).calls[name]));
    requestLog.note(client, address);
    passOnCall(owner, { from: client, address, data, caller, answer: (reply) => send(caller, { op: "reply", request, ...reply }) });
  }

  /** Opens a stream from an output, or to an input. The client gets the reply when the owner is ready, and the messages of others do not wait for that. */
  async function openStream(socket: Socket, client: string, { request, address, formats }: Extract<ClientMessage, { op: "open" }>) {
    const { id, path } = parseAddress(address);
    const object = (await coreDb.get(id)) as LiveObject | undefined;
    if (!object || !access.allows(client, object, "read")) throw notFound(id);
    const [part, name] = path as ["inputs" | "outputs", string];
    const port = (await coreDb.describedPorts(id))[part][name];
    if (port?.portType !== "stream") throw new F1Error("not-found", `"${address}" is not a stream`);
    if (part === "inputs") await access.requireWithLinks(client, object, "use");
    const isOwn = ownStreams.has(address);
    const owner = isOwn ? itself : ownerRequests.ownerOf(id);
    if (!owner) throw new F1Error("offline", `"${ownerOf(id)}" is not connected`);
    const offered = formatsOf(port.valueType);
    // Whoever receives can leave out what makes no difference, and that is the object when somebody sends to it.
    const chosen = part === "outputs" ? chooseFormat(formats, offered) : chooseFormat(offered, formats);
    // Each receiver gets a stream of its own from F1, which begins with what there was before, and nothing is left out of it.
    const format = isOwn && chosen ? { ...chosen, complete: true, receiver: crypto.randomUUID() } : chosen;
    if (!format) throw new F1Error("no-format", `"${address}" has none of the formats. It has ${JSON.stringify(offered)}`);
    requestLog.note(client, address);
    const opening = part === "outputs" ? streams.receive(socket, owner, address, format) : streams.send(socket, owner, address, format, port as InputDefinition);
    opening.then(
      (stream) => send(socket, { op: "reply", request, data: { format, stream } }),
      (error: unknown) => send(socket, { op: "reply", request, error: errorData(error) }),
    );
  }

  /** Asks the owner to carry out a call. `answer` gets what came of it, whenever that is. */
  function passOnCall(owner: Socket, { from, address, data, caller, answer }: { from: string; data: PlainRecord } & Omit<PendingCall<Socket>, "owner">) {
    const request = nextRequest();
    pendingCalls.add(request, { owner, caller, address, answer });
    send(owner, { op: "call", request, address, data, from });
  }

  /** Asks the owner of an output about the time in which F1 did not record it. The messages of others do not wait for that. */
  function askForHistory(address: string, { from, to }: HistoryPeriod): Promise<unknown> {
    const owner = ownerRequests.ownerOf(parseAddress(address).id);
    if (!owner) return Promise.reject(new F1Error("offline", `"${ownerOf(address)}" is not connected`));
    const { promise, resolve, reject } = Promise.withResolvers<unknown>();
    const request = nextRequest();
    pendingCalls.add(request, { owner, caller: undefined, address, answer: (reply) => ("error" in reply ? reject(new F1Error(reply.error.code, reply.error.message)) : resolve(reply.data)) });
    send(owner, { op: "history", request, address, from, to });
    return promise;
  }

  async function receiveReply(socket: Socket, reply: Reply) {
    const finished = pendingCalls.finish(socket, reply.request);
    if (finished) return finished.answer("error" in reply ? { error: reply.error } : { data: reply.data });
    const requested = ownerRequests.requestedOutput(socket, reply.request);
    // The request may have been cancelled while the answer was on its way.
    if (!requested) return;
    const { id, output } = requested;
    try {
      const data = "data" in reply ? (reply.data ?? undefined) : undefined;
      // Without a value, there is nothing to hold, and a timestamp alone could make a later value look old.
      const whole = isRecord(data) && data.value === undefined ? undefined : data;
      const patch = ownerRequests.replaceHeld(id, output, whole);
      if (whole !== undefined) await applied(id, await coreDb.patch({ id, data: { outputs: { [output]: patch } }, from: ownerOf(id) }));
      else if (patch !== undefined) subscriptions.distributeOnDemand(id, output, patch, sendPatch(id));
    } finally {
      // Those who wait get an answer also when the owner has sent something that is not accepted.
      await ownerRequests.finishAnswer(id, output);
    }
  }

  /**
   * Somebody asks for new values of inputs. They are passed on also when the inputs have them already, since
   * an input says what was last asked for, and not how the object is now.
   */
  async function passOn(client: string, id: string, data: PlainRecord) {
    if ((await coreDb.get(id)) === undefined) throw new F1Error("not-found", `"${id}" does not exist`);
    const owner = ownerRequests.ownerOf(id);
    // The value is not kept for later. A lamp could then turn on hours after somebody asked for it.
    if (!owner && ownerOf(id) !== frameworkName) throw new F1Error("offline", `"${ownerOf(id)}" is not connected`);
    const { changes, inputs } = await coreDb.request({ id, data });
    await applied(id, changes);
    const given = readPath(data, ["inputs"]);
    if (isRecord(given)) for (const name of Object.keys(given)) requestLog.note(client, `${id}:inputs.${name}`);
    if (owner && Object.keys(inputs).length > 0) send(owner, { op: "patch", address: id, data: { inputs }, from: client });
  }

  /** A patch that holds only what an administrator changes, such as the configuration and the user tags. */
  function isAdministratorPatch(data: unknown): data is PlainRecord {
    return isRecord(data) && Object.keys(data).length > 0 && Object.keys(data).every((part) => administratorParts.includes(part));
  }

  /**
   * Changes the configuration, the user tags and how the object is recorded, which needs the access level Change, whoever owns the object. The Core DB keeps them,
   * also when the owner is not there. If it is, it is told its configuration, which it needs.
   */
  async function changeWhatIsDecided(client: string, id: string, data: PlainRecord) {
    const object = (await coreDb.get(id)) as LiveObject | undefined;
    if (!object) throw notFound(id);
    access.require(client, object, "change");
    if (Object.hasOwn(data, "config")) {
      await applied(id, await coreDb.configure({ id, data: data.config }));
      // Before the rest, which can be refused.
      await tellConfig(id, client, true);
      for (const listener of configuredListeners) await listener(id, writeNow);
    }
    if (Object.hasOwn(data, "userTags")) await applied(id, await coreDb.tagAsUser({ id, data: data.userTags }));
    if (Object.hasOwn(data, "recording")) await applied(id, await coreDb.chooseRecording({ id, data: data.recording }));
  }

  /**
   * Gives the owner the configuration of its object, with the defaults and the real value of secret texts. It is always the whole of it, so that an
   * owner needs neither the definitions nor what it was told before. `from` is who caused it. Nothing is sent for an object that has none, unless it `hadOne`: then
   * the owner is told that it is empty now.
   */
  async function tellConfig(id: string, from: string, hadOne: boolean) {
    const owner = ownerRequests.ownerOf(id);
    const config = owner && ((await coreDb.configForOwner(id)) ?? (hadOne ? {} : undefined));
    if (config) send(owner, { op: "patch", address: id, data: { config }, from });
  }

  /** What the Core DB has, together with the on-demand value that the hub holds while somebody needs it. */
  async function read(address: string): Promise<unknown> {
    const { id, path } = parseAddress(address);
    const output = outputIn(path);
    const held = output === undefined ? undefined : (ownerRequests.held(id, output) ?? ownOnDemand.held(id, output));
    if (output === undefined || held === undefined) return coreDb.get(address);
    const stored = await coreDb.get(addressOfOutput(id, output));
    return readPath(applyPatch(stored, held), path.slice(2));
  }

  /** Tells everybody who should know about a write to an object that the Core DB has accepted. */
  async function applied(id: string, changes: ObjectChange[]) {
    /** Those who may read an object now that they could not read before. They get the whole of it when the others have got the change. */
    const shown: { socket: Socket; id: string }[] = [];
    const before = new Map(changes.flatMap((change) => (change.before === undefined ? [] : [[change.id, change.before] as const])));
    for (const change of changes) if (change.before !== undefined) shown.push(...(await reviewReaders(change.id)));
    for (const change of changes) {
      if (change.data === null) ownerRequests.removed(change.id);
      if (change.data === undefined) continue;
      if (isQueryId(change.id)) await distributeMatches(change.id, change.data as PlainRecord, before);
      else subscriptions.distribute(change.id, change.data, sendPatch(change.id), change.dataWithDefaults);
    }
    for (const each of shown) await showObject(each.socket, each.id);
    // An output may have become on demand, and its value is held only once the owner has been asked.
    await reviewOwnerRequests(id);
    for (const change of changes) if (change.recordingChanged) await reviewOwnerRequests(change.id);
    for (const change of changes) {
      for (const [output, value] of Object.entries(change.onDemand ?? {})) {
        if (!ownerRequests.hold(change.id, output, value)) continue;
        await happenedOnDemand(change.id, output);
        subscriptions.distributeOnDemand(change.id, output, value, sendPatch(change.id));
      }
    }
    for (const change of changes) await links.changed(change);
    for (const change of changes) {
      if (change.before && change.data !== null) await endForbiddenStreams((stream) => parseAddress(stream.address).id === change.id);
      const affected = access.changed(change);
      if (affected.length > 0) await reviewClients(affected);
    }
  }

  /**
   * Hides an object from those that may not read it any more, who are told that it is gone. Returns those who may read it again. It is called when the types or tags of the object
   * have changed, and costs nothing unless a role keeps something from being read.
   */
  async function reviewReaders(id: string, sockets = subscriptions.subscribersTo(id)): Promise<{ socket: Socket; id: string }[]> {
    const concerned = sockets.filter((socket) => access.hidesObjects(socket.data.name!) || subscriptions.isHidden(socket, id));
    if (concerned.length === 0) return [];
    const object = (await coreDb.get(id)) as LiveObject | undefined;
    // Gone. Somebody that it was hidden from must not hear of that either.
    if (!object) return [];
    const shown: { socket: Socket; id: string }[] = [];
    for (const socket of concerned) {
      const isHidden = !access.allows(socket.data.name!, object, "read");
      if (isHidden === subscriptions.isHidden(socket, id)) continue;
      if (isHidden) {
        subscriptions.distribute(id, null, sendPatch(id), null, socket);
        subscriptions.setHidden(socket, id, true);
        // Nothing may be asked of the owner only for this one.
        await reviewOwnerRequests(id);
      } else shown.push({ socket, id });
    }
    return shown;
  }

  /** Gives somebody who may read an object again what is known of it, as if it had just been made. */
  async function showObject(socket: Socket, id: string) {
    subscriptions.setHidden(socket, id, false);
    await reviewOwnerRequests(id);
    const object = (await coreDb.get(id)) as LiveObject | undefined;
    if (!object) return;
    const config = await coreDb.get(`${id}:config`);
    subscriptions.distribute(id, object, sendPatch(id), { ...object, ...(config !== undefined && { config }) }, socket);
    for (const output of subscriptions.outputsOf(id)) {
      const held = ownerRequests.held(id, output) ?? ownOnDemand.held(id, output);
      if (held !== undefined) subscriptions.distributeOnDemand(id, output, held, sendPatch(id), socket);
    }
  }

  /** Sends a change of the matches of a query. Nobody hears of an object that it may not read. `before` has what the objects were whose types or tags have changed. */
  async function distributeMatches(query: string, data: PlainRecord, before: ReadonlyMap<string, NonNullable<ObjectChange["before"]> | null>) {
    const readers = subscriptions.subscribersTo(query).filter((socket) => access.hidesObjects(socket.data.name!));
    const objects = new Map<string, LiveObject | undefined>();
    if (readers.length > 0) for (const id of Object.keys(data)) objects.set(id, (await coreDb.get(id)) as LiveObject | undefined);
    subscriptions.distribute(query, data, (socket, all) => {
      const client = socket.data.name!;
      if (!access.hidesObjects(client)) return send(socket, { op: "patch", address: query, data: all });
      const seen = Object.entries(all as PlainRecord).flatMap(([id, change]): [string, unknown][] => {
        const object = objects.get(id);
        const earlier = before.has(id) ? before.get(id) : object;
        const wasSeen = earlier ? access.allows(client, earlier, "read") : false;
        const isSeen = object !== undefined && access.allows(client, object, "read");
        if (change === null || !isSeen) return wasSeen ? [[id, null]] : [];
        return [[id, wasSeen ? change : summaryOf(object)]];
      });
      if (seen.length > 0) send(socket, { op: "patch", address: query, data: Object.fromEntries(seen) });
    });
  }

  /** The role of these clients, or what it allows, is another one now. Each is given as it was before. What they have open follows. */
  async function reviewClients(affected: readonly AccessOfClient[]) {
    links.accessChanged();
    const earlier = new Map(affected.map((client) => [client.name, client]));
    for (const socket of sockets) {
      const client = socket.data.name === undefined ? undefined : earlier.get(socket.data.name);
      if (!client) continue;
      for (const id of subscriptions.idsOf(socket)) {
        if (!isQueryId(id)) for (const each of await reviewReaders(id, [socket])) await showObject(each.socket, each.id);
        else await reviewMatches(socket, id, client);
      }
    }
    await endForbiddenStreams(({ client }) => client !== itself && earlier.has((client as Socket).data.name!));
  }

  /** Sends what a client may see of a query now and could not see before, and removes the opposite. */
  async function reviewMatches(socket: Socket, query: string, before: AccessOfClient) {
    const matches = Object.entries((await coreDb.get(query)) as Record<string, LiveObject>);
    const changed = matches.flatMap(([id, object]): [string, unknown][] => {
      const wasSeen = accessOfClient(before, object).level !== "none";
      const isSeen = access.allows(before.name, object, "read");
      return wasSeen === isSeen ? [] : [[id, isSeen ? object : null]];
    });
    if (changed.length > 0) subscriptions.distribute(query, Object.fromEntries(changed), sendPatch(query), undefined, socket);
  }

  /** Ends those of the streams that their clients may not have any more. */
  async function endForbiddenStreams(isConcerned: (stream: ReturnType<typeof streams.open>[number]) => boolean) {
    for (const stream of streams.open().filter(isConcerned)) {
      const object = (await coreDb.get(parseAddress(stream.address).id)) as LiveObject | undefined;
      if (stream.client !== itself && object && !access.allows((stream.client as Socket).data.name!, object, stream.isSender ? "use" : "read")) stream.end();
    }
  }

  /** Tells the Core DB the whole value of an on-demand state, since only the hub has it, and it may be recorded. */
  async function happenedOnDemand(id: string, output: string) {
    const { value, ts } = ownerRequests.held(id, output) ?? {};
    await coreDb.happened({ id, output, ts: typeof ts === "number" ? ts : Date.now(), data: value });
  }

  /**
   * Removes the types that a client had in an earlier version and does not use any more. A client sends each type the first time one of its
   * objects has it, so only a client that was connected the last time too is looked at. One that is removed too early comes back when it is used.
   */
  async function removeUnusedTypes() {
    const connected = new Set([...sockets].map((socket) => socket.data.name).filter((name) => name !== undefined));
    const lasting = new Set([...connected].filter((name) => connectedBefore.has(name)).map(pluginOf));
    for (const plugin of lasting) for (const id of await coreDb.unusedTypes(plugin)) await remove(id);
    connectedBefore = connected;
  }

  /** The name that the types of a client begin with, which is the same for all instances of a plugin. */
  const pluginOf = (client: string) => pluginContacts.get(client)?.plugin ?? client;

  /** Removes an object of F1 itself. */
  async function remove(id: string) {
    await applied(id, await coreDb.patch({ id, data: null, from: frameworkName }));
  }

  function sendPatch(id: string) {
    return (socket: Socket, data: unknown) => send(socket, { op: "patch", address: id, data });
  }

  /** What is needed may have changed, because somebody has subscribed or left. */
  async function reviewNeeds(id: string) {
    if (!isQueryId(id)) return reviewOwnerRequests(id);
    await (subscriptions.has(id) ? coreDb.openQuery(id) : coreDb.closeQuery(id));
  }

  /** Whether a connection of this client has been welcomed. */
  function isConnected(name: string): boolean {
    return [...sockets].some((socket) => socket.data.name === name);
  }

  /** The addresses that the connections of a client subscribe to, sorted. Nothing while it is not connected. */
  function addressesOfClient(name: string): string[] {
    const addresses = new Set<string>();
    for (const socket of sockets) {
      if (socket.data.name !== name) continue;
      for (const address of subscriptions.addressesOf(socket)) addresses.add(address);
    }
    return [...addresses].sort();
  }

  async function reviewOwnerRequests(id: string) {
    const followed = subscriptions.outputsOf(id);
    ownOnDemand.review(id, followed);
    // What is recorded is wanted all the time, and so is what a link carries.
    const wanted = new Set([...followed, ...(await coreDb.recordedOnRequest(id)), ...links.neededOutputs(id)]);
    const object = wanted.size > 0 ? await coreDb.get(id) : undefined;
    const described = object === undefined ? {} : await coreDb.describedOutputs(id);
    await ownerRequests.review(id, wanted, object as LiveObject | undefined, described);
  }

  /** The hub must know where to send a call, so only the latest connection of a client that announces something owns its objects. */
  async function becomeOwner(socket: Socket, client: string, id: string) {
    const previous = owningConnections.get(client);
    owningConnections.set(client, socket);
    if (previous && previous !== socket) {
      end(previous, "replaced");
      await removeClient(previous);
    }
    ownerRequests.announced(id, socket);
    offlineObjects.returned(id);
  }

  /** The connection has ended, so it neither owns nor needs anything. */
  async function removeClient(socket: Socket) {
    streams.clientGone(socket);
    await clients.leave(socket);
    const { name } = socket.data;
    // The requests of a client are forgotten when its last connection ends, so that a reconnecting client starts again.
    if (name !== undefined && ![...sockets].some((other) => other !== socket && other.data.name === name)) requestLog.forget(name);
    if (name !== undefined && owningConnections.get(name) === socket) owningConnections.delete(name);
    for (const { address, answer } of pendingCalls.connectionGone(socket)) {
      const message = `The connection to "${name}" was lost during the call to "${address}", so nobody knows whether it had an effect`;
      answer({ error: { code: "result-unknown", message } });
    }
    offlineObjects.lost(await ownerRequests.ownerGone(socket));
    for (const id of subscriptions.removeAll(socket)) await reviewNeeds(id);
  }

  /** Sends an event to each client that subscribes to it, and tells the Core DB, which may record it. */
  async function emit(client: string, { address, data, ts }: Extract<ClientMessage, { op: "emit" }>) {
    const { id, path } = parseAddress(address);
    if ((await coreDb.get(id)) === undefined) throw new F1Error("not-found", `"${id}" does not exist`);
    if (client !== ownerOf(id)) throw new F1Error("not-allowed", `Only "${ownerOf(id)}" can send events from "${id}"`);
    const now = Date.now();
    const event = { op: "emit", address, data, ts: Math.min(ts ?? now, now), from: client } satisfies HubMessage;
    await coreDb.happened({ id, output: outputIn(path)!, ts: event.ts, data });
    for (const subscriber of subscriptions.subscribersOf(address)) send(subscriber, event);
    await links.happened(id, outputIn(path)!, event.ts, data);
  }

  /** For F1 itself. It is finished when everybody who should know has been told. */
  function write(op: "set" | "patch", id: string, data: object, { before = () => {}, mayWait = false } = {}): Promise<void> {
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    inOrder(() => {
      before();
      return coreDb[op]({ id, data, from: frameworkName, mayWait }).then((changes) => applied(id, changes)).then(resolve, reject);
    });
    return promise;
  }

  async function writeNow(id: string, data: object | null): Promise<void> {
    await applied(id, await coreDb[data === null ? "patch" : "set"]({ id, data, from: frameworkName }));
  }

  function send(socket: Socket, message: HubMessage) {
    socket.data.outbox!.send(message);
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
    announce: (id, data) => write("set", id, data),
    patch: (id, data) => write("patch", id, data),
    get: (address) => coreDb.get(address),
    answerCalls: (idOrPrefix, calls) => void ownCalls.set(idOrPrefix, calls),
    answerStreams: (address, open) => void ownStreams.set(address, open),
    inTurn(step) {
      const { promise, resolve, reject } = Promise.withResolvers<void>();
      inOrder(() => step(writeNow).then(resolve, reject));
      return promise;
    },
    onConfigured: (listener) => void configuredListeners.push(listener),
    admitPlugin(name, secret, contact) {
      clients.admitPlugin(name, secret, contact?.connectionsChanged);
      if (contact) pluginContacts.set(name, contact);
    },
    showPluginProblems(name, texts) {
      // When it is its turn among the messages, so that what the plugin sent earlier is removed too.
      return write("patch", `plugin/${name}`, { outputs: { error: { value: texts } } }, { before: () => void pluginProblems.set(name, texts), mayWait: true });
    },
    forgetPlugin(name, { forgetsSaved = false, keepsTypes = false } = {}) {
      const { promise, resolve, reject } = Promise.withResolvers<void>();
      const forget = async () => {
        const plugin = pluginOf(name);
        pluginContacts.delete(name);
        pluginProblems.delete(name);
        await clients.forgetPlugin(name);
        if ((await coreDb.get(`plugin/${name}`)) !== undefined) await remove(`plugin/${name}`);
        for (const id of Object.keys((await coreDb.get(queryId({ owner: name }))) as object)) {
          const isKept = !forgetsSaved && (await coreDb.get(`${id}:persist`)) === true;
          // Offline at once, since nobody expects it back.
          await applied(id, await (isKept ? coreDb.markOffline(id) : coreDb.patch({ id, data: null, from: name })));
        }
        if (forgetsSaved) await coreDb.forgetOwner(name);
        if (!keepsTypes) for (const id of await coreDb.unusedTypes(plugin, { isGone: true })) await remove(id);
      };
      inOrder(() => forget().then(resolve, reject));
      return promise;
    },
    becameGuests: clients.becameGuests,
    subscriptions(address) {
      const { id, path } = parseAddress(address);
      const output = outputIn(path);
      return {
        clients: subscriptions.subscribersOf(address).length,
        ownerAsked: output !== undefined && ownerRequests.isAsked(id, output),
      };
    },
    async stop() {
      clearInterval(pinging);
      clearInterval(reviewingTypes);
      ownOnDemand.stop();
      historyObject.stop();
      streams.stop();
      links.stop();
      await server.stop(true);
      await work;
      // The Core DB may be closed from now on.
      hasStopped = true;
      offlineObjects.stop();
    },
  };
}

/** The name of the client whose object has this ID, such as `kitchen-tablet` for `client/kitchen-tablet`. */
function clientNameOf(id: string): string {
  return id.slice("client/".length);
}

function expectWebSocket(): Response {
  return new Response("Framework1 expects a WebSocket", { status: 426 });
}

function errorData(reason: unknown): ErrorData {
  if (reason instanceof F1Error) return { code: reason.code, message: reason.message };
  console.error(reason);
  return { code: "failed", message: "Something went wrong inside Framework1" };
}
