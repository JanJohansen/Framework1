import { applyPatch, type Described, type HistoryRequest, type NotificationGiven, type ObjectQuery, type OutputEvent } from "@f1/sdk";
import type { Ask, FromThread, ToThread } from "./thread-messages.ts";

type Handler<Given> = (given: Given) => unknown;

/** The same as a `Subscription` of the SDK. It lasts until the node calls `cancel` or the flow stops. What goes wrong in a handler is an error of the node. */
export interface NodeSubscription {
  readonly data: any;
  readonly ready: Promise<void>;
  onChange(handler: Handler<any>): void;
  onEvent(handler: Handler<OutputEvent>): void;
  onLost(handler: Handler<number>): void;
  cancel(): void;
}

/** What a node can use of F1. The thread has no connection, so the engine does it, and nothing but notifications is changed. */
export interface NodeF1 {
  /** Returns the ID of the notification, or `null` when nobody is to see it. The key is the node's own. */
  show(given: NotificationGiven): Promise<string | null>;
  /** Without a key, everything that the node has going on is over. */
  end(key?: string): Promise<void>;
  /** These are the same as in the SDK. */
  get(target: string | ObjectQuery, options?: { history?: HistoryRequest }): Promise<any>;
  describe(id: string): Promise<Described>;
  subscribe(target: string | ObjectQuery, given?: readonly string[] | { history: HistoryRequest }): NodeSubscription;
  /** Runs something that nobody waits for. What goes wrong is an error of the node. */
  run(what: () => unknown): void;
}

type News = Extract<ToThread, { do: "change" | "event" | "lost" }>;

/** The side of the thread: gives each node its `NodeF1`, and passes on what the engine answers and tells. */
export function connectNodes(send: (message: FromThread) => void) {
  const waiting = new Map<number, { resolve(value: unknown): void; reject(text: string): void }>();
  const receivers = new Map<number, (news: News) => void>();
  let last = 0;

  function ask(node: string, what: Ask): Promise<unknown> {
    // Made here, since its stack then has the line of the script that asked.
    const error = new Error();
    return new Promise((resolve, reject) => {
      const request = ++last;
      waiting.set(request, {
        resolve,
        reject(text) {
          error.message = text;
          reject(error);
        },
      });
      send({ is: "ask", node, request, ask: what });
    });
  }

  function forNode(node: string, run: (what: () => unknown) => void): NodeF1 {
    /** A script seldom waits for these, so what goes wrong is shown without that. */
    function told<Value>(asked: Promise<Value>): Promise<Value> {
      asked.catch((error: unknown) => run(() => Promise.reject(error)));
      return asked;
    }

    function subscribe(target: string | ObjectQuery, given?: readonly string[] | { history: HistoryRequest }): NodeSubscription {
      const isQuery = typeof target !== "string";
      const subscription = ++last;
      let data: unknown = isQuery ? {} : undefined;
      const changeHandlers: Handler<unknown>[] = [];
      const eventHandlers: Handler<OutputEvent>[] = [];
      const lostHandlers: Handler<number>[] = [];
      const tell = <Given>(handlers: readonly Handler<Given>[], what: Given) => {
        for (const handler of handlers) if (receivers.has(subscription)) run(() => handler(what));
      };
      receivers.set(subscription, (news) => {
        if (news.do === "event") return tell(eventHandlers, news.event);
        if (news.do === "lost") return tell(lostHandlers, news.count);
        data = isQuery ? applyPatch(data, news.change) : news.change;
        tell(changeHandlers, news.change);
      });
      const ready = told(ask(node, { what: "subscribe", target, given, subscription }) as Promise<void>);
      const onlyForEvents = () => {
        if (isQuery) throw new Error("A query has no events. Subscribe to the address of the event instead");
      };
      return {
        get data() {
          return data;
        },
        ready,
        onChange: (handler) => void changeHandlers.push(handler),
        onEvent(handler) {
          onlyForEvents();
          eventHandlers.push(handler);
        },
        onLost(handler) {
          onlyForEvents();
          lostHandlers.push(handler);
        },
        cancel() {
          if (receivers.delete(subscription)) send({ is: "unsubscribe", subscription });
        },
      };
    }

    return {
      run,
      show: (given) => told(ask(node, { what: "show", given }) as Promise<string | null>),
      end: (key) => told(ask(node, { what: "end", ...(key !== undefined && { key }) }) as Promise<void>),
      get: (target, options) => ask(node, { what: "get", target, options }),
      describe: (id) => ask(node, { what: "describe", id }) as Promise<Described>,
      subscribe,
    };
  }

  return {
    forNode,
    answer({ request, value, error }: Extract<ToThread, { do: "answer" }>) {
      const asked = waiting.get(request);
      waiting.delete(request);
      if (error === undefined) asked?.resolve(value);
      else asked?.reject(error);
    },
    receive: (news: News) => receivers.get(news.subscription)?.(news),
  };
}
