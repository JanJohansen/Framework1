import { addressOfOutput, F1Error, isRecord, readPath, type HistoryRequest as SentHistoryRequest, type OpenedStream, type PlainRecord, type StreamFormat } from "@f1/protocol";
import { completeSettings, type ClientSettings } from "./client-settings.ts";
import { openConnection, type ConnectionState, type EnterAdministratorCode, type ErrorSource, type Request } from "./connection.ts";
import { describeObject } from "./describe.ts";
import { createDefinitionMessages } from "./definition-messages.ts";
import { followHistory, sentRequest, type HistoryRequest } from "./history.ts";
import { createOwnedObjects } from "./owned-objects.ts";
import { createOwnPlugin } from "./own-plugin.ts";
import { idOfQuery, subscribeToQuery } from "./queries.ts";
import { createScope, type Changes, type ErrorListener, type Scope } from "./scope.ts";
import { connectStream } from "./streams.ts";
import { callListener, createSubscriptions, type Subscription } from "./subscriptions.ts";

/** JavaScript lets a timer with a longer time, in milliseconds, run out at once. It is more than 24 days. */
const longestTimer = 2 ** 31 - 1;

/** The outermost scope, which lasts as long as the program. Closing it ends the connection. */
export type Client = Scope;

export interface ConnectOptions extends ClientSettings {
  /**
   * Called if the client is new and has to be approved. `code` is to be shown to the user, who then
   * recognises the client. A page calls `enterAdministratorCode` with what the user enters. Without this
   * function, the code is written to the console.
   *
   * It is also called when an administrator has disabled the client, now or earlier, with `true` for `isDisabled`. Nobody
   * is then asked for an approval. The client goes on by itself when it is enabled. With `true` for `isRefused`, an administrator
   * has refused to let the client in, and it is called again if the client may ask again.
   */
  onWaiting?(code: string, enterAdministratorCode: EnterAdministratorCode, isDisabled: boolean, isRefused: boolean): void;
}

/**
 * Connects to F1, and is finished when the client has been approved and welcomed. Everything else is done
 * with the scope it returns. If the connection is lost later, it is made again, the objects are announced
 * again and the subscriptions go on. A plugin that F1 has started, and a page that F1 serves, need no options.
 */
export async function connect({ onWaiting = writeCode, ...given }: Partial<ConnectOptions> = {}): Promise<Client> {
  const settings = completeSettings(given);
  const { name } = settings;
  const errorListeners = new Set<{ listener: ErrorListener }>();
  const connectionListeners = new Set<{ listener: (state: ConnectionState) => void }>();
  const owned = createOwnedObjects(
    (id, data) => connection.send({ op: "patch", address: id, data }),
    () => connection.now(),
  );
  const connection = await openConnection(settings, {
    onWaiting: (enterAdministratorCode, isDisabled, isRefused) => onWaiting(settings.code, enterAdministratorCode, isDisabled, isRefused),
    onPatch: (id, data) => subscriptions.receivePatch(id, data),
    onRequest(id, data) {
      const inputs = readPath(data, ["inputs"]);
      if (isRecord(inputs)) owned.carryOut(id, inputs);
      const config = readPath(data, ["config"]);
      if (isRecord(config)) owned.configure(id, config);
    },
    onCall: owned.call,
    onHistory: owned.history,
    onOpen: (address, opened) => owned.openStream(address, () => connectStream(settings.url, opened, () => connection.now())),
    onEmit: (address, event) => subscriptions.receiveEvent(address, event),
    onEventsLost: (address, count) => subscriptions.receiveLost(address, count),
    onSubscribe: owned.start,
    onUnsubscribe: owned.stop,
    onError: reportError,
    onConnectionLost() {
      owned.contactLost();
      subscriptions.lost();
    },
    onReconnect() {
      definitions.sendAgain();
      for (const message of owned.contactBack()) connection.send(message);
      // The hub answers in order. If the contact is lost before, all of it is sent again the next time.
      const confirm = () => owned.contactConfirmed().forEach(connection.send);
      connection.request({ op: "ping" }, { resolve: confirm, reject: () => {} });
      for (const id of owned.removed()) sendRemoval(id);
      ownPlugin.sendAgain();
      subscriptions.renew();
    },
    onClosed(reason) {
      owned.stopAll();
      subscriptions.end(new F1Error("offline", "The connection to Framework1 has been closed"));
      if (reason) reportError(reason, { about: "connect", address: undefined });
    },
    onState(state) {
      for (const { listener } of [...connectionListeners]) callListener(listener, state);
    },
  });
  const subscriptions = createSubscriptions({
    decideLater: connection.decideLater,
    reportRefused(address, error) {
      // That the connection has been closed is not about this subscription.
      if (error.code !== "offline") reportError(error, { about: "subscribe", address });
    },
  });

  function reportError(error: F1Error, source: ErrorSource) {
    const failed = [source.about, source.address].filter((part) => part !== undefined).join(" ");
    if (errorListeners.size === 0) console.error(`${failed}: ${error.message} (${error.code})`);
    for (const { listener } of errorListeners) listener(error, source);
  }

  const ownPlugin = createOwnPlugin(name, (id, data) => connection.send({ op: "patch", address: id, data }));
  const definitions = createDefinitionMessages((address, data) => connection.send({ op: "set", address, data }));

  /** The definitions in the data are sent, and only their names are left in it. */
  function withTypeNames({ type, definition, ...others }: Pick<Changes, "type" | "definition">) {
    return {
      ...others,
      ...(type && { type: definitions.typeNames(type) }),
      ...(definition !== undefined && { definition: definition && definitions.definition(definition) }),
    };
  }

  function request(message: Request): Promise<unknown> {
    const { promise, resolve, reject } = Promise.withResolvers<unknown>();
    connection.request(message, { resolve, reject });
    return promise;
  }

  /** The time limit is kept here, because the hub has none. A reply that comes after it makes no difference. */
  async function call(address: string, given: PlainRecord): Promise<unknown> {
    const { f1Timeout } = given;
    if (f1Timeout !== undefined && !(typeof f1Timeout === "number" && f1Timeout > 0)) {
      throw new F1Error("invalid", "f1Timeout must be a number of milliseconds above 0");
    }
    const { promise, resolve, reject } = Promise.withResolvers<unknown>();
    const mayHaveHappened = `so nobody knows whether the call to "${address}" had an effect`;
    connection.request(
      { op: "call", address, data: given },
      { resolve, reject, lost: () => reject(new F1Error("result-unknown", `The connection to Framework1 was lost, ${mayHaveHappened}`)) },
    );
    if (f1Timeout === undefined || f1Timeout > longestTimer) return promise;
    const timer = setTimeout(() => reject(new F1Error("timeout", `There was no answer within ${f1Timeout} ms, ${mayHaveHappened}`)), f1Timeout);
    return promise.finally(() => clearTimeout(timer));
  }

  async function openStream(address: string, formats: readonly StreamFormat[] | undefined) {
    const opened = (await request({ op: "open", address, ...(formats && { formats }) })) as OpenedStream;
    return connectStream(settings.url, opened, () => connection.now());
  }

  /** Sent again when the connection is back, if it is lost before F1 has answered. */
  function sendRemoval(id: string) {
    connection.request(
      { op: "patch", address: id, data: null },
      {
        resolve: () => owned.removalDone(id),
        reject(error) {
          if (error.code === "offline") return;
          owned.removalDone(id);
          // F1 has removed it already, or never heard of it.
          if (error.code !== "not-found") reportError(error, { about: "patch", address: id });
        },
      },
    );
  }

  /** Sends an event if anybody needs it. Without a time, F1 gives it the time when it arrives, or when it happened if there was no contact. */
  function sendEvent(id: string, output: string, data: unknown, ts?: number) {
    if (owned.happens(id, output, data, ts)) connection.send({ op: "emit", address: addressOfOutput(id, output), data, ...(ts !== undefined && { ts }) });
  }

  const historyHost = {
    subscribe: subscriptions.subscribe,
    get: (address: string, history: SentHistoryRequest) => request({ op: "get", address, history }),
    addConnectionListener: (listener: (state: ConnectionState) => void) => addListener(connectionListeners, listener),
    reportRefused: (address: string, error: F1Error) => reportError(error, { about: "get", address }),
  };

  return createScope(
    {
      name,
      announce(objectName, { whileNeeded = {}, onInput = {}, onCall = {}, onConfig, onHistory, onStreamInput = {}, onStreamOutput = {}, ...given }) {
        const id = `${name}/${objectName}`;
        const object = { ...given, ...(onHistory && { givesHistory: true }) };
        connection.send({ op: "set", address: id, data: owned.announce(id, withTypeNames(object), object, { whileNeeded, onInput, onCall, onConfig, onHistory, onStreamInput, onStreamOutput }) });
        connection.decideLater(() => owned.startNeeded(id));
        return {
          id,
          get config() {
            return owned.configOf(id);
          },
          patch(changes) {
            const data = owned.patch(id, withTypeNames(changes), changes);
            if (data !== undefined) connection.send({ op: "patch", address: id, data });
          },
          emit: (output: string, data?: unknown) => sendEvent(id, output, data),
          emitAt: (ts: number, output: string, data?: unknown) => sendEvent(id, output, data, ts),
          remove() {
            owned.remove(id);
            sendRemoval(id);
          },
        };
      },
      get(target, { history } = {}) {
        const address = typeof target === "string" ? target : idOfQuery(target);
        return request({ op: "get", address, ...(history && { history: sentRequest(history) }) });
      },
      describe: (id) => describeObject((address) => request({ op: "get", address }), id),
      subscribe(target, given = []) {
        if (typeof target !== "string") return subscribeToQuery(subscriptions.subscribe, target, given as readonly string[]) as Subscription<unknown>;
        const { history } = given as { history?: HistoryRequest };
        return history ? followHistory(historyHost, target, history) : subscriptions.subscribe(target);
      },
      async patch(id, changes) {
        if (changes === null) {
          owned.remove(id);
          await request({ op: "patch", address: id, data: null });
          return owned.removalDone(id);
        }
        const data = owned.patch(id, changes, {});
        if (data !== undefined) await request({ op: "patch", address: id, data });
      },
      call: (address, given = {}) => call(address, given),
      openStream,
      plugin: ownPlugin,
      get connection() {
        return connection.state;
      },
      addConnectionListener: (listener) => addListener(connectionListeners, listener),
      addErrorListener: (listener) => addListener(errorListeners, listener),
    },
    connection.close,
  );
}

/** Returns what removes it. The same function can be added several times. */
function addListener<Listener>(listeners: Set<{ listener: Listener }>, listener: Listener): () => void {
  const entry = { listener };
  listeners.add(entry);
  return () => listeners.delete(entry);
}

function writeCode(code: string, _: EnterAdministratorCode, isDisabled: boolean, isRefused: boolean): void {
  if (isRefused) return console.log("This client has been refused in Framework1. It waits until an administrator lets it ask again");
  if (isDisabled) return console.log("This client is disabled in Framework1. It goes on when an administrator enables it");
  console.log(`Waiting to be approved in Framework1. The code is ${code}`);
}
