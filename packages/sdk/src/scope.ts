import { F1Error, type AnnouncedObject, type LiveObject, type ObjectPatch } from "@f1/protocol";
import type { ErrorSource } from "./connection.ts";
import type { WhileNeeded } from "./owned-objects.ts";
import type { Subscription } from "./subscriptions.ts";

/** The whole object for an ID. What a part contains is not known. */
export type DataAt<Address extends string> = string extends Address
  ? unknown
  : Address extends `${string}:${string}`
    ? unknown
    : LiveObject;

export interface Announcement extends AnnouncedObject {
  /**
   * For outputs that cost something to produce. The function runs when the first subscriber comes, and
   * the one it returns when the last has gone. Only for events and on-demand states, since other states
   * are always sent.
   */
  whileNeeded?: Record<string, WhileNeeded>;
}

/** What an owner uses to change an object it has announced. */
export interface OwnedObject {
  readonly id: string;
  patch(changes: ObjectPatch): void;
  /** Sends an event, if anybody subscribes to it. */
  emit(output: string, data?: unknown): void;
  remove(): void;
}

export type ErrorListener = (error: F1Error, source: ErrorSource) => void;

/**
 * Everything a program can do with F1, and what decides how long its subscriptions live. `connect`
 * returns the outermost scope, and `scope()` makes one inside another. Give each part of a program that
 * comes and goes, such as a component or a script, a scope of its own, and close it when the part is
 * gone. Its subscriptions and listeners then end with it, and nothing has to be cancelled by hand.
 */
export interface Scope {
  /**
   * Creates an object owned by this client. The name is the ID without the client's own name. The
   * object belongs to the client, and stays when the scope is closed.
   */
  announce(name: string, object: Announcement): OwnedObject;
  get<Address extends string>(address: Address): Promise<DataAt<Address>>;
  /** Subscriptions to the same address share one at the hub, in whatever scope they are. */
  subscribe<Address extends string>(address: Address): Subscription<DataAt<Address>>;
  /** Changes only what is given, and waits until the hub has accepted it. `null` removes the object. */
  patch(id: string, changes: ObjectPatch | null): Promise<void>;
  /**
   * Tells about errors that nobody waits for, such as an announced object that is refused. They are
   * written to the console as long as there is no listener.
   */
  onError(listener: ErrorListener): void;
  /** Makes a scope inside this one. */
  scope(): Scope;
  /** Cancels the subscriptions, removes the listeners and closes the scopes inside this one. */
  close(): void;
}

/** What the scopes of a program share. */
export interface SharedClient {
  announce(name: string, object: Announcement): OwnedObject;
  get(address: string): Promise<unknown>;
  subscribe(address: string): Subscription<unknown>;
  patch(id: string, changes: ObjectPatch | null): Promise<void>;
  /** Returns what removes the listener. */
  addErrorListener(listener: ErrorListener): () => void;
}

/** `onClose` runs after everything in the scope has ended. */
export function createScope(client: SharedClient, onClose: () => void): Scope {
  const endings = new Set<() => void>();
  let isClosed = false;

  /** Returns a function that ends it earlier. */
  function endWithScope(end: () => void): () => void {
    const endOnce = () => {
      if (endings.delete(endOnce)) end();
    };
    endings.add(endOnce);
    return endOnce;
  }

  /** What is started after the scope has been closed would never be ended. */
  function requireOpen() {
    if (isClosed) throw new F1Error("invalid", "The scope has been closed");
  }

  return {
    announce: client.announce,
    get<Address extends string>(address: Address) {
      return client.get(address) as Promise<DataAt<Address>>;
    },
    subscribe<Address extends string>(address: Address) {
      requireOpen();
      const subscription = client.subscribe(address);
      subscription.cancel = endWithScope(subscription.cancel);
      return subscription as Subscription<DataAt<Address>>;
    },
    patch: client.patch,
    onError(listener) {
      requireOpen();
      endWithScope(client.addErrorListener(listener));
    },
    scope() {
      requireOpen();
      const inner = createScope(client, () => forgetInner());
      const forgetInner = endWithScope(() => inner.close());
      return inner;
    },
    close() {
      if (isClosed) return;
      isClosed = true;
      for (const end of [...endings]) end();
      onClose();
    },
  };
}
