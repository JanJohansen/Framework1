import type { AnnouncedObject, LiveObject, ObjectPatch } from "@f1/protocol";
import { openConnection, type Request } from "./connection.ts";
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

export interface Client {
  /** Creates an object owned by this client. The name is the ID without the client's own name. */
  announce(name: string, object: AnnouncedObject): OwnedObject;
  get<Address extends string>(address: Address): Promise<DataAt<Address>>;
  subscribe<Address extends string>(address: Address): Subscription<DataAt<Address>>;
  /** Ends the connection, and everything that uses it. */
  close(): void;
}

export async function connect({ url, name }: ConnectOptions): Promise<Client> {
  const connection = await openConnection(url, name, {
    onPatch: (id, data) => subscriptions.receivePatch(id, data),
  });
  const subscriptions = createSubscriptions({
    requestSubscribe: (address, handler) => connection.request({ op: "subscribe", address }, handler),
    sendUnsubscribe: (address) => connection.send({ op: "unsubscribe", address }),
  });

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
    close: connection.close,
  };
}
