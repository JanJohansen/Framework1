import { getCurrentInstance, inject, onScopeDispose, shallowRef, type App, type InjectionKey } from "vue";
import type { Client } from "./client.ts";
import type { Scope } from "./scope.ts";
import type { Subscription } from "./subscriptions.ts";

const clientKey: InjectionKey<Client> = Symbol("f1");

/** Gives the components of an app the client of the page, which they get with `useF1`. */
export function provideF1(app: App<any>, client: Client): void {
  app.provide(clientKey, client);
}

/**
 * Gives the component a scope of its own, with the same interface as everywhere else. `data` of a
 * subscription and `connection` are reactive, and Vue closes the scope when the component is removed, so nothing has to be
 * cancelled. Call it directly in `setup`. What it returns can be used at any time after that.
 */
export function useF1(): Scope {
  if (!getCurrentInstance()) {
    throw new Error("useF1 must be called directly in setup of a component, and not later, such as after an await or in a function that handles a click");
  }
  const client = inject(clientKey, undefined);
  if (!client) throw new Error("useF1 found no connection. Call provideF1(app, await connect()) before the app is mounted");
  const scope = client.scope();
  onScopeDispose(scope.close);
  return withReactiveData(scope);
}

function withReactiveData(scope: Scope): Scope {
  const subscribe = scope.subscribe as (...given: unknown[]) => Subscription<unknown>;
  const connection = shallowRef(scope.connection);
  scope.onConnection((state) => (connection.value = state));
  return {
    ...scope,
    get connection() {
      return connection.value;
    },
    subscribe: ((...given: unknown[]) => reactiveSubscription(subscribe(...given))) as Scope["subscribe"],
    scope: () => withReactiveData(scope.scope()),
  };
}

function reactiveSubscription(subscription: Subscription<unknown>): Subscription<unknown> {
  // Every change gives new data instead of changing the old, so Vue does not have to look inside it.
  const data = shallowRef(subscription.data);
  subscription.onChange((changed) => (data.value = changed));
  return {
    get data() {
      return data.value;
    },
    get ready() {
      return subscription.ready;
    },
    onChange: subscription.onChange,
    onEvent: subscription.onEvent,
    onLost: subscription.onLost,
    cancel: () => subscription.cancel(),
  };
}
