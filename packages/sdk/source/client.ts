import type { AnnouncedObject, F1Error, LiveObject, ObjectPatch } from "@f1/protocol";
import { openConnection, type ErrorSource, type Request } from "./connection.ts";
import { createSubscriptions, type Subscription } from "./subscriptions.ts";

export interface ConnectOptions {
  url: string;
  name: string;
}

/** The whole object for an ID. What a part contains is not known. */
export type DataAt<Address extends string> = string extends Address
  ? unknown
  : Address extends `${string}:${string}`
    ? unknown
    : LiveObject;

/** What an owner uses to change an object it has announced. */
export interface OwnedObject {
  readonly id: string;
  patch(changes: ObjectPatch): void;
  remove(): void;
}

export type ErrorListener = (error: F1Error, source: ErrorSource) => void;

export interface Client {
  /** Creates an object owned by this client. The name is the ID without the client's own name. */
  announce(name: string, object: AnnouncedObject): OwnedObject;
  get<Address extends string>(address: Address): Promise<DataAt<Address>>;
  subscribe<Address extends string>(address: Address): Subscription<DataAt<Address>>;
  /** Changes only what is given, and waits until the hub has accepted it. `null` removes the object. */
  patch(id: string, changes: ObjectPatch | null): Promise<void>;
  /**
   * Tells about errors that nobody waits for, such as an announced object that is refused. They are
   * written to the console as long as there is no listener.
   */
  onError(listener: ErrorListener): void;
  /** Ends the connection, and everything that uses it. */
  close(): void;
}

export async function connect({ url, name }: ConnectOptions): Promise<Client> {
  const errorListeners: ErrorListener[] = [];
  const connection = await openConnection(url, name, {
    onPatch: (id, data) => subscriptions.receivePatch(id, data),
    onError: reportError,
  });
  const subscriptions = createSubscriptions({
    requestSubscribe: (address, handler) => connection.request({ op: "subscribe", address }, handler),
    sendUnsubscribe: (address) => connection.send({ op: "unsubscribe", address }),
    reportRefused(address, error) {
      // The end of the connection is not about this subscription.
      if (error.code !== "offline") reportError(error, { about: "subscribe", address });
    },
  });

  function reportError(error: F1Error, source: ErrorSource) {
    if (errorListeners.length === 0) console.error(`${source.about} ${source.address}: ${error.message} (${error.code})`);
    for (const listener of errorListeners) listener(error, source);
  }

  function request(message: Request): Promise<unknown> {
    const { promise, resolve, reject } = Promise.withResolvers<unknown>();
    connection.request(message, { resolve, reject });
    return promise;
  }

  return {
    announce(objectName, object) {
      const id = `${name}/${objectName}`;
      connection.send({ op: "set", address: id, data: object });
      return {
        id,
        patch: (changes) => connection.send({ op: "patch", address: id, data: changes }),
        remove: () => connection.send({ op: "patch", address: id, data: null }),
      };
    },
    get<Address extends string>(address: Address) {
      return request({ op: "get", address }) as Promise<DataAt<Address>>;
    },
    subscribe<Address extends string>(address: Address) {
      return subscriptions.subscribe(address) as Subscription<DataAt<Address>>;
    },
    async patch(id, changes) {
      await request({ op: "patch", address: id, data: changes });
    },
    onError(listener) {
      errorListeners.push(listener);
    },
    close: connection.close,
  };
}
