// Sketch of the client library. Loaded twice in the trial, like two plugins that each contain a copy.
import { getCurrentScope, onScopeDispose, reactive } from "@vue/runtime-core";

type Shared = { users: number; atHub: boolean; value: any; listeners: Set<(value: any) => void> };

// One for each page. Its interface is plain data and functions only.
export class Connection {
  sent: string[] = [];
  #shared = new Map<string, Shared>();
  #changed = new Set<string>();

  use(address: string, listener: (value: any) => void) {
    let shared = this.#shared.get(address);
    if (!shared) this.#shared.set(address, (shared = { users: 0, atHub: false, value: undefined, listeners: new Set() }));
    shared.users++;
    shared.listeners.add(listener);
    if (shared.value !== undefined) listener(shared.value);
    this.#review(address);
    let used = true;
    return () => {
      if (!used) return;
      used = false;
      shared.users--;
      shared.listeners.delete(listener);
      this.#review(address);
    };
  }

  // What is sent is decided when the running code has finished, so moving from one component to another sends nothing.
  #review(address: string) {
    if (this.#changed.size === 0) queueMicrotask(() => {
      for (const each of this.#changed) {
        const shared = this.#shared.get(each)!;
        if (shared.users > 0 !== shared.atHub) {
          shared.atHub = shared.users > 0;
          this.sent.push(`${shared.atHub ? "subscribe" : "unsubscribe"} ${each}`);
        }
        if (!shared.atHub) this.#shared.delete(each);
      }
      this.#changed.clear();
    });
    this.#changed.add(address);
  }

  receive(address: string, value: any) {
    const shared = this.#shared.get(address);
    if (!shared) return;
    shared.value = value;
    for (const listener of shared.listeners) listener(value);
  }

  scope() {
    return new Scope(this);
  }
}

// One for each component. Has the same interface as the connection, and remembers what it has opened.
export class Scope {
  #cancels = new Set<() => void>();
  closed = false;
  private connection: Connection;
  constructor(connection: Connection) { this.connection = connection; }
  subscribe(address: string, listener: (value: any) => void) {
    if (this.closed) return () => {};
    const cancel = this.connection.use(address, listener);
    this.#cancels.add(cancel);
    return cancel;
  }
  close() {
    this.closed = true;
    for (const cancel of this.#cancels) cancel();
    this.#cancels.clear();
  }
}

const place = Symbol.for("f1.connection");
export const pageConnection = (): Connection => ((globalThis as any)[place] ??= new Connection());

// The Vue part: makes a scope, ties it to the component, and makes the data reactive.
export function useF1() {
  if (!getCurrentScope()) throw new Error("useF1 must be called directly in the setup of a component");
  const scope = pageConnection().scope();
  onScopeDispose(() => scope.close());
  return {
    subscribe(address: string) {
      const data = reactive<{ value: any }>({ value: undefined });
      scope.subscribe(address, (value) => (data.value = value));
      return data;
    },
  };
}
