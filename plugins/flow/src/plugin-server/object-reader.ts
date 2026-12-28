import type { ObjectQuery, OutputEvent, Scope, Subscription } from "@f1/sdk";
import type { Ask, ToThread } from "./thread-messages.ts";

type News = Extract<ToThread, { do: "change" | "event" | "lost" }>;
type Reading = Exclude<Ask, { what: "show" | "end" }>;

/**
 * Reads from F1 for the nodes of a flow, whose thread has no connection of its own. Get one with `startReader` when the flow starts, give it
 * what the nodes ask for, and close it when the flow stops. Nothing in it can change anything in F1.
 */
export interface ObjectReader {
  /** Finished with the answer. For a subscription that is when what there is now has been told. */
  ask(node: string, ask: Reading): Promise<unknown>;
  unsubscribe(subscription: number): void;
  close(): void;
}

/** `tell` gets the news of the subscriptions, and `count` how many objects a node subscribes to in all, each time that is another number. */
export function startReader(f1: Scope, tell: (news: News) => void, count: (node: string, objects: number) => void): ObjectReader {
  const scope = f1.scope();
  const subscriptions = new Map<number, { readonly node: string; readonly scope: Scope; objects: number }>();
  const counted = new Map<string, number>();
  // A script says itself what it reads, so TypeScript cannot know it here.
  const get = f1.get as (target: string | ObjectQuery, options?: object) => Promise<unknown>;

  function countFor(node: string) {
    const objects = [...subscriptions.values()].reduce((sum, each) => sum + (each.node === node ? each.objects : 0), 0);
    if ((counted.get(node) ?? 0) === objects) return;
    counted.set(node, objects);
    count(node, objects);
  }

  async function subscribe(node: string, { target, given, subscription }: Extract<Reading, { what: "subscribe" }>) {
    const own = scope.scope();
    const entry = { node, scope: own, objects: typeof target === "string" ? 1 : 0 };
    subscriptions.set(subscription, entry);
    countFor(node);
    const live = (own.subscribe as (target: string | ObjectQuery, given?: unknown) => Subscription<unknown, undefined, unknown>)(target, given);
    let isTold = false;
    function change(change: unknown) {
      isTold = true;
      tell({ do: "change", subscription, change });
      if (typeof target === "string") return;
      entry.objects = Object.keys(live.data as object).length;
      countFor(node);
    }
    live.onChange(change);
    if (typeof target === "string") {
      live.onEvent((event: OutputEvent) => tell({ do: "event", subscription, event }));
      live.onLost((lost) => tell({ do: "lost", subscription, count: lost }));
    }
    await live.ready;
    // Another node can have subscribed to the same before, and it is then there already without a change.
    if (!isTold && live.data !== undefined) change(live.data);
  }

  function unsubscribe(subscription: number) {
    const entry = subscriptions.get(subscription);
    if (!entry) return;
    subscriptions.delete(subscription);
    entry.scope.close();
    countFor(entry.node);
  }

  return {
    async ask(node, ask) {
      if (ask.what === "get") return get(ask.target, ask.options);
      if (ask.what === "describe") return f1.describe(ask.id);
      try {
        await subscribe(node, ask);
      } catch (error) {
        unsubscribe(ask.subscription);
        throw error;
      }
      return undefined;
    },
    unsubscribe,
    close() {
      subscriptions.clear();
      scope.close();
    },
  };
}
