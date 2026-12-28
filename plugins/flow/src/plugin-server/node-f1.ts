import type { NotificationGiven } from "@f1/sdk";
import type { FoundObject, ObjectSearch } from "../types/found-objects.ts";
import type { Ask, FromThread, ToThread } from "./thread-messages.ts";

/** Something that a node follows, until it calls `stop` or the flow stops. */
export interface Following {
  /** Finished when the node has been told about all that there is now. */
  readonly ready: Promise<void>;
  stop(): void;
}

/** What a node can use of F1. The thread has no connection, so the engine does it, and nothing but notifications is changed. */
export interface NodeF1 {
  /** Returns the ID of the notification, or `null` when nobody is to see it. The key is the node's own. */
  show(given: NotificationGiven): Promise<string | null>;
  /** Without a key, everything that the node has going on is over. */
  end(key?: string): Promise<void>;
  find(search: ObjectSearch): Promise<FoundObject[]>;
  /** Tells about each object that there is, each new one, and each change, with the object as it was before. `onGone` gets the object as it was last. */
  follow(search: ObjectSearch, onChange?: (object: FoundObject, before?: FoundObject) => unknown, onGone?: (object: FoundObject) => unknown): Following;
  /** Tells what is at the address now and each time it changes, or each event there. */
  followValue(address: string, onValue: (value: unknown) => unknown): Following;
  /** Runs something that nobody waits for. What goes wrong is an error of the node. */
  run(what: () => unknown): void;
}

type News = Extract<ToThread, { do: "found" | "value" }>;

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
    function followWith(what: (following: number) => Ask, receive: (news: News) => void): Following {
      const following = ++last;
      receivers.set(following, receive);
      return {
        ready: told(ask(node, what(following)) as Promise<void>),
        stop() {
          if (receivers.delete(following)) send({ is: "unfollow", following });
        },
      };
    }
    return {
      run,
      show: (given) => told(ask(node, { what: "show", given }) as Promise<string | null>),
      end: (key) => told(ask(node, { what: "end", ...(key !== undefined && { key }) }) as Promise<void>),
      find: async (search) => frozen((await ask(node, { what: "find", search })) as FoundObject[]),
      follow(search, onChange, onGone) {
        const known = new Map<string, FoundObject>();
        return followWith(
          (following) => ({ what: "follow", search, following }),
          (news) => {
            if (news.do !== "found") return;
            // Each by itself, so that an error with one of them does not keep the node from the others.
            for (const object of news.changed) {
              const before = known.get(object.id);
              known.set(object.id, frozen(object));
              if (onChange) run(() => onChange(object, before));
            }
            for (const id of news.gone) {
              const object = known.get(id);
              known.delete(id);
              if (object && onGone) run(() => onGone(object));
            }
          },
        );
      },
      followValue: (address, onValue) => followWith((following) => ({ what: "followValue", address, following }), (news) => news.do === "value" && run(() => onValue(news.value))),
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
    receive: (news: News) => receivers.get(news.following)?.(news),
  };
}

/** Changing what was found would change nothing in F1, so it is an error instead. */
function frozen<Value>(value: Value): Value {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const each of Object.values(value)) frozen(each);
  }
  return value;
}
