import { addressOfOutput, F1Error, isRecord, readPath } from "@f1/protocol";
import { completeSettings, type ClientSettings } from "./client-settings.ts";
import { openConnection, type ConnectionState, type EnterAdministratorCode, type ErrorSource, type Request } from "./connection.ts";
import { createDefinitionMessages } from "./definition-messages.ts";
import { createOwnedObjects } from "./owned-objects.ts";
import { createOwnPlugin } from "./own-plugin.ts";
import { idOfQuery, subscribeToQuery } from "./queries.ts";
import { createScope, type Changes, type ErrorListener, type Scope } from "./scope.ts";
import { callListener, createSubscriptions, type Subscription } from "./subscriptions.ts";

/** The outermost scope, which lasts as long as the program. Closing it ends the connection. */
export type Client = Scope;

export interface ConnectOptions extends ClientSettings {
  /**
   * Called if the client is new and has to be approved. `code` is to be shown to the user, who then
   * recognises the client. A page calls `enterAdministratorCode` with what the user enters. Without this
   * function, the code is written to the console.
   */
  onWaiting?(code: string, enterAdministratorCode: EnterAdministratorCode): void;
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
  const owned = createOwnedObjects((id, data) => connection.send({ op: "patch", address: id, data }));
  const connection = await openConnection(settings, {
    onWaiting: (enterAdministratorCode) => onWaiting(settings.code, enterAdministratorCode),
    onPatch: (id, data) => subscriptions.receivePatch(id, data),
    onRequest(id, data) {
      const inputs = readPath(data, ["inputs"]);
      if (isRecord(inputs)) owned.carryOut(id, inputs);
    },
    onEmit: (address, event) => subscriptions.receiveEvent(address, event),
    onEventsLost: (address, count) => subscriptions.receiveLost(address, count),
    onSubscribe: owned.start,
    onUnsubscribe: owned.stop,
    onError: reportError,
    onConnectionLost() {
      owned.stopAll();
      subscriptions.lost();
    },
    onReconnect() {
      definitions.sendAgain();
      for (const [id, object] of owned.all()) connection.send({ op: "set", address: id, data: object });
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

  return createScope(
    {
      announce(objectName, { whileNeeded = {}, onInput = {}, ...object }) {
        const id = `${name}/${objectName}`;
        connection.send({ op: "set", address: id, data: owned.announce(id, withTypeNames(object), object, { whileNeeded, onInput }) });
        connection.decideLater(() => owned.startNeeded(id));
        return {
          id,
          patch(changes) {
            const data = owned.patch(id, withTypeNames(changes), changes);
            if (data !== undefined) connection.send({ op: "patch", address: id, data });
          },
          emit(output: string, data?: unknown) {
            if (owned.isNeeded(id, output)) connection.send({ op: "emit", address: addressOfOutput(id, output), data });
          },
          remove() {
            owned.remove(id);
            sendRemoval(id);
          },
        };
      },
      get: (target) => request({ op: "get", address: typeof target === "string" ? target : idOfQuery(target) }),
      subscribe(target, parts = []) {
        if (typeof target === "string") return subscriptions.subscribe(target);
        return subscribeToQuery(subscriptions.subscribe, target, parts) as Subscription<unknown>;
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

function writeCode(code: string): void {
  console.log(`Waiting to be approved in Framework1. The code is ${code}`);
}
