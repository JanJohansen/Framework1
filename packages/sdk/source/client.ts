import type { AnnouncedObject, LiveObject } from "@f1/protocol";
import { openConnection } from "./connection.ts";

export interface ConnectOptions {
  url: string;
  name: string;
}

/** The whole object for an ID. The type of a part is not known. */
export type DataAt<Address extends string> = string extends Address
  ? unknown
  : Address extends `${string}:${string}`
    ? unknown
    : LiveObject;

export interface OwnedObject {
  readonly id: string;
}

export interface Client {
  announce(name: string, object: AnnouncedObject): OwnedObject;
  get<Address extends string>(address: Address): Promise<DataAt<Address>>;
  close(): void;
}

export async function connect({ url, name }: ConnectOptions): Promise<Client> {
  const connection = await openConnection(url, name);
  return {
    announce(objectName, object) {
      const id = `${name}/${objectName}`;
      connection.send({ op: "set", address: id, data: object });
      return { id };
    },
    get<Address extends string>(address: Address) {
      return connection.request({ op: "get", address }) as Promise<DataAt<Address>>;
    },
    close: connection.close,
  };
}
