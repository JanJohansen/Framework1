import { standardTypeOf, type AnyValueType, type LiveObject, type Scope } from "@f1/sdk";
import type { FoundObject, FoundPort, ObjectSearch } from "../types/found-objects.ts";
import type { Ask, ToThread } from "./thread-messages.ts";

type News = Extract<ToThread, { do: "found" | "value" }>;
type Described = Awaited<ReturnType<Scope["describe"]>>;
type Reading = Exclude<Ask, { what: "show" | "end" }>;

/** In milliseconds. What changes in this time is told together, since an object often changes several times in the same moment. */
const gatheredFor = 20;

/**
 * Finds and follows objects in F1 for the nodes of a flow, whose thread has no connection of its own. Get one with `startReader` when the flow starts, give it
 * what the nodes ask for, and close it when the flow stops. It only reads.
 */
export interface ObjectReader {
  /** Finished with what was found, or when what there is now has been told. */
  ask(node: string, ask: Reading): Promise<unknown>;
  unfollow(following: number): void;
  close(): void;
}

/** `tell` gets what is new about what is followed, and `count` how many objects a node follows in all, each time that is another number. */
export function startReader(f1: Scope, tell: (news: News) => void, count: (node: string, objects: number) => void): ObjectReader {
  const scope = f1.scope();
  const followings = new Map<number, { readonly node: string; readonly scope: Scope; objects: number }>();
  const counted = new Map<string, number>();

  function countFor(node: string) {
    const objects = [...followings.values()].reduce((sum, each) => sum + (each.node === node ? each.objects : 0), 0);
    if ((counted.get(node) ?? 0) === objects) return;
    counted.set(node, objects);
    count(node, objects);
  }

  async function follow(node: string, search: ObjectSearch, following: number) {
    const own = scope.scope();
    const entry = { node, scope: own, objects: 0 };
    followings.set(following, entry);
    const followed = new Map<string, FollowedObject>();
    let changed = new Set<string>();
    let gone: string[] = [];
    let timer: Timer | undefined;
    const isFollowed = () => followings.has(following);

    function flush() {
      clearTimeout(timer);
      timer = undefined;
      if (!isFollowed()) return;
      const objects = [...changed].flatMap((id) => followed.get(id)?.read() ?? []);
      if (objects.length > 0 || gone.length > 0) tell({ do: "found", following, changed: objects, gone });
      changed = new Set();
      gone = [];
    }
    const flushSoon = () => void (timer ??= setTimeout(flush, gatheredFor));

    const matches = own.subscribe(search);
    function review() {
      if (!isFollowed()) return;
      for (const id of Object.keys(matches.data)) {
        if (followed.has(id)) continue;
        followed.set(id, followObject(own, id, () => {
          changed.add(id);
          flushSoon();
        }));
      }
      for (const [id, object] of followed) {
        if (Object.hasOwn(matches.data, id)) continue;
        object.stop();
        followed.delete(id);
        changed.delete(id);
        gone.push(id);
        flushSoon();
      }
      entry.objects = followed.size;
      countFor(node);
    }
    matches.onChange(review);
    await matches.ready;
    review();
    await Promise.all([...followed.values()].map(({ ready }) => ready));
    flush();
  }

  async function followValue(node: string, address: string, following: number) {
    const own = scope.scope();
    followings.set(following, { node, scope: own, objects: 1 });
    countFor(node);
    const subscription = own.subscribe(address);
    let isTold = false;
    const send = (value: unknown) => {
      isTold = true;
      tell({ do: "value", following, value });
    };
    subscription.onChange((value) => !isEventPort(value) && send(value));
    subscription.onEvent(({ data }) => send(data));
    await subscription.ready;
    const { data } = subscription;
    if (!isTold && data !== undefined && !isEventPort(data)) send(data);
  }

  async function find(search: ObjectSearch): Promise<FoundObject[]> {
    const found = await Promise.all(
      Object.keys(await f1.get(search)).map(async (id) => {
        // It can be removed meanwhile.
        const parts = await Promise.all([f1.get(id) as Promise<LiveObject>, f1.describe(id)]).catch(() => undefined);
        return parts ? [foundObject(...parts)] : [];
      }),
    );
    return found.flat();
  }

  function unfollow(following: number) {
    const entry = followings.get(following);
    if (!entry) return;
    followings.delete(following);
    entry.scope.close();
    countFor(entry.node);
  }

  return {
    async ask(node, ask) {
      if (ask.what === "find") return find(ask.search);
      try {
        await (ask.what === "follow" ? follow(node, ask.search, ask.following) : followValue(node, ask.address, ask.following));
      } catch (error) {
        unfollow(ask.following);
        throw error;
      }
      return undefined;
    },
    unfollow,
    close() {
      followings.clear();
      scope.close();
    },
  };
}

interface FollowedObject {
  /** Finished when it can be read, or is gone already. */
  readonly ready: Promise<void>;
  /** `undefined` until all of it has arrived, and when it is gone. */
  read(): FoundObject | undefined;
  stop(): void;
}

/** Follows the whole object. What its types say about it is asked for again only when that can be different. */
function followObject(f1: Scope, id: string, changed: () => void): FollowedObject {
  const own = f1.scope();
  const subscription = own.subscribe(id);
  let described: Described | undefined;
  let describedFor: string | undefined;
  let describing: Promise<void> = Promise.resolve();
  function review(): Promise<void> {
    const object = subscription.data as LiveObject | undefined;
    if (!object) return Promise.resolve();
    const about = JSON.stringify([object.type, object.definition]);
    if (about !== describedFor) {
      describedFor = about;
      describing = f1.describe(id).then(
        (answer) => {
          if (describedFor === about) described = answer;
        },
        // It has been removed meanwhile.
        () => {},
      );
      return describing.then(changed);
    }
    if (described) changed();
    return describing;
  }
  subscription.onChange(() => void review());
  return {
    ready: subscription.ready.then(review),
    read: () => (subscription.data !== undefined && described ? foundObject(subscription.data as LiveObject, described) : undefined),
    stop: () => own.close(),
  };
}

/** What a subscription to an event itself has as its data is no value. */
const isEventPort = (value: unknown) => typeof value === "object" && value !== null && (value as { portType?: unknown }).portType === "event";

function foundObject({ id, type, name, description, owner, online, tags = {}, userTags = {}, inputs = {}, outputs, calls = {}, config }: LiveObject, described: Described): FoundObject {
  const defaults = Object.fromEntries(Object.entries(described.config).flatMap(([field, { default: value }]) => (value === undefined ? [] : [[field, value]])));
  return {
    id,
    type,
    name: name ?? id,
    ...(description !== undefined && { description }),
    owner,
    online,
    tags,
    userTags,
    config: { ...defaults, ...config },
    inputs: foundPorts(described.inputs, inputs),
    outputs: foundPorts(described.outputs, outputs),
    calls: foundPorts(described.calls, calls),
  };
}

type PortDescription = { readonly name?: string; readonly description?: string; readonly portType?: string; readonly valueType?: unknown };

/** All that are described, and those that are there without being described. */
function foundPorts(described: Readonly<Record<string, PortDescription>>, present: Readonly<Record<string, { value?: unknown; ts?: number }>>): Record<string, FoundPort> {
  const port = (key: string): FoundPort => {
    const { name, description, portType, valueType } = described[key] ?? {};
    const { value, ts } = present[key] ?? {};
    const { type, unit } = valueType === undefined ? ({} as { type?: string; unit?: unknown }) : standardTypeOf(valueType as AnyValueType);
    const known = { value, ts, name, description, portType, valueType: type, unit };
    return Object.fromEntries(Object.entries(known).filter(([, each]) => each !== undefined)) as FoundPort;
  };
  return Object.fromEntries([...new Set([...Object.keys(described), ...Object.keys(present)])].map((key) => [key, port(key)]));
}
