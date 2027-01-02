import {
  addressOfOutput,
  argumentsFrom,
  formatOfLink,
  frameworkName,
  isRecord,
  levelOfCall,
  linkType,
  ownerOf,
  problemWithArguments,
  problemWithValue,
  queryId,
  readLinkEnds,
  readPath,
  whyNotLinked,
  type AccessLevel,
  type CallDefinition,
  type Definition,
  type InputDefinition,
  type LinkEnds,
  type LiveObject,
  type ObjectChange,
  type PlainRecord,
  type StreamFormat,
} from "@f1/protocol";

/** In milliseconds. An event that is older than this starts nothing, so that an old press of a doorbell does not ring now. */
const oldestEvent = 10_000;
/** A link in a loop that carries more often than this in a second is stopped. */
const mostInLoop = 100;
const second = 1000;
/** How long a link waits before it opens a stream again that has ended by itself, in milliseconds. */
const reopenAfter = 1000;

/** What the links need from the hub. */
export interface LinksOptions {
  /** Reads an object or a part of it, with the on-demand values that the hub holds. */
  read(address: string): Promise<unknown>;
  /** Everything that the types of the object and its own definition describe, with every value type of a plugin replaced by what it is based on. */
  described(id: string): Promise<DescribedPorts>;
  /** Whether the owner of the object is connected and has announced it. */
  isReachable(id: string): boolean;
  /** Why this client, which made a link, may not do this much with the object, or `undefined` when it may. */
  whyRefused(client: string, object: LiveObject, needed: AccessLevel): string | undefined;
  /** Asks the owner of the object for a value of an input, on behalf of the owner of the link. Fails if that cannot be done. */
  setInput(from: string, id: string, input: string, value: unknown): Promise<void>;
  /** Makes a call. `failed` gets the text when the owner has answered that it could not be done. */
  call(from: string, id: string, call: string, given: PlainRecord, failed: (text: string) => void): void;
  /** Carries a stream from an output to an input. Finished when both owners are ready, with what ends it. `closed` is told when it has ended, whoever did it. */
  connectStream(from: string, to: string, route: StreamRoute, closed: () => void): Promise<() => void>;
  /** Changes the outputs of the link itself. */
  show(linkId: string, outputs: PlainRecord): Promise<void>;
  /** What is needed from the owner of this object has changed. */
  reviewNeeds(id: string): Promise<void>;
  /** Runs a step when it is its turn among the messages. */
  inOrder(step: () => Promise<void>): void;
}

export interface DescribedPorts {
  inputs: NonNullable<Definition["inputs"]>;
  outputs: NonNullable<Definition["outputs"]>;
  calls: NonNullable<Definition["calls"]>;
}

/**
 * Carries data across all links. A link is an object with the type `link@1`, made by any client. The hub tells what has changed and what has happened,
 * and calls `carry` when it has handled a message, so that of several values in one message only the last is carried.
 *
 * An input gets the value of a state when that is another one than the link carried last. That one rule covers a new link, an owner that comes back
 * and a restart of F1. What was carried last is therefore saved with the link, in its output `value`.
 */
export interface Links {
  /** Finds the links that were saved. */
  prepare(): Promise<void>;
  /** Something about an object has changed, which can be a link, or an end of one. */
  changed(change: ObjectChange): Promise<void>;
  /** The object has been announced, also when it is just as it was. */
  announced(id: string): Promise<void>;
  /** The outputs of the object that links need, and that the owner therefore has to send. */
  neededOutputs(id: string): string[];
  happened(id: string, output: string, ts: number, data: unknown): Promise<void>;
  /** What clients may do has changed, so each link is checked again. */
  accessChanged(): void;
  /** The IDs of everything that links lead to from these objects, however many links that takes. A link that is disabled leads nowhere. */
  linkedFrom(ids: readonly string[]): string[];
  /** Gives the inputs what they have not got yet. */
  carry(): Promise<void>;
  /** Nothing is opened again after this. */
  stop(): void;
}

interface Link {
  readonly id: string;
  readonly owner: string;
  readonly ends: LinkEnds;
  /** What the ports are, or why nothing can be carried. `undefined` until it has been looked up, and again when an end has changed. */
  route?: Route | { problem: string };
  /** What it carried last. */
  carried?: { value: unknown };
  /** What `error` of the link says now. */
  problem: string | undefined;
  /** Whether it was a part of a loop that never came to rest. */
  isStopped: boolean;
  /** Whether its owner lets it carry nothing for now. */
  isDisabled: boolean;
  /** The stream that it carries now, or is opening. */
  stream?: OpenStream;
  /** When it began to count, and how often it has carried since. */
  counting: { since: number; times: number };
}

/** How a stream is carried: in which format, and whether the input accepts several senders. */
export interface StreamRoute {
  readonly format: StreamFormat;
  readonly severalSenders: boolean;
}

interface OpenStream {
  readonly route: StreamRoute;
  /** Set when the link does not want it any more, also while it is being opened. */
  isUnwanted: boolean;
  end?: () => void;
}

/** What the ports at the two ends are, for a link that can carry. */
type Route = { isEvent: boolean; stream?: StreamRoute } & ({ input: InputDefinition | undefined } | { call: CallDefinition | undefined });

const typeObject = {
  type: ["type@1"],
  description: "A link from an output of one object to an input or a call of another. F1 carries the data",
  definition: {
    outputs: {
      value: { portType: "state", valueType: "json@1", description: "What the link carried last. For an event without a value, it is true" },
      disabled: { portType: "state", valueType: "boolean@1", description: "Whether the owner has disabled the link, so that it carries nothing for now" },
    },
  },
};

export { typeObject as linkTypeObject };

export function createLinks(options: LinksOptions): Links {
  const { read, described, isReachable, whyRefused, setInput, call, connectStream, show, reviewNeeds, inOrder } = options;
  const links = new Map<string, Link>();
  /** The links that begin or end at an object, by its ID, in the order in which they were made. */
  const fromObject = new Map<string, Set<Link>>();
  const toObject = new Map<string, Set<Link>>();
  /** Those that may have something to carry. */
  const waiting = new Set<Link>();
  /** The links whose streams are to be opened again. */
  const reopening = new Set<ReturnType<typeof setTimeout>>();

  function add(object: LiveObject) {
    const link: Link = {
      id: object.id,
      owner: ownerOf(object.id),
      ends: readLinkEnds(object.from, object.to),
      carried: object.outputs.value?.value === undefined ? undefined : { value: object.outputs.value.value },
      problem: (object.outputs.error?.value as string[] | undefined)?.[0],
      isStopped: false,
      isDisabled: object.outputs.disabled?.value === true,
      counting: { since: 0, times: 0 },
    };
    links.set(link.id, link);
    fromObject.getOrInsertComputed(link.ends.from.id, () => new Set()).add(link);
    toObject.getOrInsertComputed(link.ends.to.id, () => new Set()).add(link);
    waiting.add(link);
    return link;
  }

  function remove(link: Link) {
    links.delete(link.id);
    waiting.delete(link);
    endStream(link);
    for (const [map, id] of [[fromObject, link.ends.from.id], [toObject, link.ends.to.id]] as const) {
      map.get(id)?.delete(link);
      if (map.get(id)?.size === 0) map.delete(id);
    }
    // Another link can have waited for the input to be free.
    for (const other of toObject.get(link.ends.to.id) ?? []) lookAgain(other);
  }

  function lookAgain(link: Link) {
    link.route = undefined;
    waiting.add(link);
  }

  const linksAt = (id: string) => [...(fromObject.get(id) ?? []), ...(toObject.get(id) ?? [])];

  async function say(link: Link, problem: string | undefined) {
    if (link.problem === problem) return;
    link.problem = problem;
    await show(link.id, { error: { value: problem === undefined ? [] : [problem] } });
  }

  function endStream(link: Link) {
    const { stream } = link;
    link.stream = undefined;
    if (!stream) return;
    stream.isUnwanted = true;
    stream.end?.();
  }

  /** Opens the stream of a link that can carry one, unless it is open. The messages do not wait for the owners. */
  function carryStream(link: Link, route: StreamRoute) {
    if (link.stream && Bun.deepEquals(link.stream.route, route)) return;
    endStream(link);
    const stream: OpenStream = { route, isUnwanted: false };
    link.stream = stream;
    const { from, to } = link.ends;
    let hasEnded = false;
    const ended = (problem?: string) => {
      if (hasEnded) return;
      hasEnded = true;
      const isCurrent = link.stream === stream;
      if (isCurrent) link.stream = undefined;
      inOrder(async () => {
        if (!links.has(link.id) || link.stream) return;
        await show(link.id, { value: { value: false } });
        if (problem !== undefined) await say(link, problem);
      });
      if (!isCurrent) return;
      const timer = setTimeout(() => {
        reopening.delete(timer);
        inOrder(async () => void (links.has(link.id) && waiting.add(link)));
      }, reopenAfter);
      reopening.add(timer);
    };
    const opening = async () => connectStream(`${from.id}:outputs.${from.output}`, `${to.id}:inputs.${to.name}`, route, () => ended());
    opening().then(
      (end) => {
        if (stream.isUnwanted) return end();
        stream.end = end;
        inOrder(async () => {
          if (link.stream !== stream) return;
          link.problem = undefined;
          await show(link.id, { value: { value: true }, error: { value: [] } });
        });
      },
      (error: unknown) => ended(error instanceof Error ? error.message : String(error)),
    );
  }

  /** Whether the owner of the link may do anything. One that is only away for a while may, but not one that is disabled or no longer installed. */
  async function isAllowed(owner: string): Promise<boolean> {
    if (owner === frameworkName) return true;
    const plugin = await read(`plugin/${owner}`);
    if (plugin !== undefined) return readPath(plugin, ["outputs", "disabled", "value"]) !== true;
    const client = await read(`client/${owner}`);
    return client !== undefined && readPath(client, ["outputs", "disabled", "value"]) !== true && readPath(client, ["outputs", "type", "value"]) !== "plugin";
  }

  /** Finds out what the ports are. The objects can come later, and it is then looked up again. */
  async function findRoute({ id, owner, ends: { from, to } }: Link): Promise<Route | { problem: string }> {
    if (!(await isAllowed(owner))) return { problem: `"${owner}", which made the link, is disabled or not installed` };
    const source = (await read(from.id)) as LiveObject | undefined;
    // What the owner of the link may not read does not exist for it.
    if (!source || whyRefused(owner, source, "read") !== undefined) return { problem: `"${from.id}" is not there` };
    const target = (await read(to.id)) as LiveObject | undefined;
    if (!target || whyRefused(owner, target, "read") !== undefined) return { problem: `"${to.id}" is not there` };
    const output = (await described(from.id)).outputs[from.output];
    // One that nobody has described is an event, unless the object has it.
    const isEvent = output ? output.portType === "event" : !Object.hasOwn(source.outputs, from.output);
    const ports = await described(to.id);
    const port = to.part === "inputs" ? ports.inputs[to.name] : ports.calls[to.name];
    if (!port && !Object.hasOwn(target[to.part] ?? {}, to.name)) return { problem: `"${to.id}" has no ${to.part === "inputs" ? "input" : "call"} "${to.name}"` };
    if (!isEvent && to.part === "calls") return { problem: whyNotLinked({ portType: "state" }, {})! };
    const needed = to.part === "calls" ? levelOfCall(port as CallDefinition | undefined) : "use";
    // Also for its owner, since a link can be made by something that only carries out what others have drawn.
    if (needed === "administer") return { problem: whyNotLinked({ portType: "event" }, { accessLevel: needed })! };
    const refusal = whyRefused(owner, target, needed);
    if (refusal !== undefined) return { problem: refusal };
    const reason = output && port && whyNotLinked(output, port);
    if (reason !== undefined) return { problem: reason };
    const streamFormat = output?.portType === "stream" && port ? formatOfLink(output, port as InputDefinition) : undefined;
    const severalSenders = streamFormat !== undefined && (port as InputDefinition).severalSenders === true;
    if (!isEvent && !severalSenders) {
      const other = [...(toObject.get(to.id) ?? [])].find((each) => each.id !== id && each.ends.to.name === to.name && each.ends.to.part === "inputs" && each.route && "isEvent" in each.route && !each.route.isEvent);
      if (other) return { problem: `The input already follows "${other.ends.from.id}:outputs.${other.ends.from.output}", and can follow only one ${streamFormat ? "stream" : "state"}` };
    }
    return to.part === "inputs" ? { isEvent, ...(streamFormat && { stream: { format: streamFormat, severalSenders } }), input: port as InputDefinition | undefined } : { isEvent, call: port as CallDefinition | undefined };
  }

  /** The route of a link that can carry now. Says why when it cannot. */
  async function usableRoute(link: Link): Promise<Route | undefined> {
    if (link.isStopped) return undefined;
    if (link.isDisabled) {
      await say(link, undefined);
      return undefined;
    }
    link.route ??= await findRoute(link);
    if ("problem" in link.route) {
      await say(link, link.route.problem);
      return undefined;
    }
    const { to } = link.ends;
    if (ownerOf(to.id) !== frameworkName && !isReachable(to.id)) {
      await say(link, `"${ownerOf(to.id)}" is not connected`);
      return undefined;
    }
    if ((await read(`${to.id}:${to.part}.${to.name}`)) === undefined) {
      await say(link, `"${to.name}" of "${to.id}" cannot be used right now`);
      return undefined;
    }
    return link.route;
  }

  /** Whether what the link gives can come back to where it begins, through other links. */
  function isInLoop({ ends }: Link): boolean {
    const seen = new Set<string>();
    const next = [ends.to.id];
    for (let id = next.pop(); id !== undefined; id = next.pop()) {
      if (id === ends.from.id) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const { ends: others } of fromObject.get(id) ?? []) next.push(others.to.id);
    }
    return false;
  }

  /** Counts one more, and returns `false` when that is too often for a link in a loop. */
  async function mayCarry(link: Link): Promise<boolean> {
    const now = Date.now();
    if (now - link.counting.since >= second) link.counting = { since: now, times: 0 };
    if (++link.counting.times <= mostInLoop) return true;
    link.counting = { since: now, times: 0 };
    if (!isInLoop(link)) return true;
    link.isStopped = true;
    await say(link, `Stopped, because it is a part of a loop that did not come to rest: it carried more than ${mostInLoop} times in a second`);
    await reviewNeeds(link.ends.from.id);
    return false;
  }

  /** Gives the value to the input or the call, and notes it. */
  async function give(link: Link, route: Route, value: unknown): Promise<void> {
    const { to } = link.ends;
    const given = "call" in route ? argumentsFrom(value, route.call ?? {}) : {};
    const problem = "call" in route ? route.call && problemWithArguments(route.call, given) : problemWithValue(route.input?.valueType, value);
    if (problem !== undefined) return say(link, `Not carried: ${problem}`);
    if (!(await mayCarry(link))) return;
    try {
      if ("call" in route) call(link.owner, to.id, to.name, given, (text) => inOrder(() => say(link, `The call failed: ${text}`)));
      else await setInput(link.owner, to.id, to.name, value);
    } catch (error) {
      return say(link, error instanceof Error ? error.message : String(error));
    }
    link.carried = { value: value ?? true };
    link.problem = undefined;
    await show(link.id, { value: { value: link.carried.value }, error: { value: [] } });
  }

  return {
    async prepare() {
      for (const id of Object.keys((await read(queryId({ type: linkType }))) as object)) add((await read(id)) as LiveObject);
    },

    async changed({ id, data, onDemand }) {
      const link = links.get(id);
      if (data === null && link) {
        remove(link);
        await reviewNeeds(link.ends.from.id);
      }
      const isNew = !link && isRecord(data) && Array.isArray(data.type) && data.type.includes(linkType);
      if (isNew) {
        const { ends } = add((await read(id)) as LiveObject);
        await reviewNeeds(ends.from.id);
      }
      const disabled = link && readPath(data, ["outputs", "disabled"]);
      if (link && disabled !== undefined) {
        link.isDisabled = isRecord(disabled) && disabled.value === true;
        waiting.add(link);
        await reviewNeeds(link.ends.from.id);
      }
      // What a type says can matter to any link, but it seldom changes.
      if (id.startsWith("type/") || id.startsWith("value-type/")) for (const each of links.values()) lookAgain(each);
      if (readPath(data, ["outputs", "disabled"]) !== undefined || (data === null && /^(plugin|client)\//.test(id))) {
        const owner = id.slice(id.indexOf("/") + 1);
        for (const each of links.values()) if (each.owner === owner) lookAgain(each);
      }
      const isAnotherObject = data === null || (isRecord(data) && ["type", "definition", "inputs", "calls", "tags", "userTags"].some((part) => Object.hasOwn(data, part)));
      if (isAnotherObject) for (const each of linksAt(id)) lookAgain(each);
      const outputs = { ...(isRecord(data?.outputs) && data.outputs), ...onDemand };
      for (const each of fromObject.get(id) ?? []) {
        if (!Object.hasOwn(outputs, each.ends.from.output)) continue;
        // The output can be there for the first time.
        if (each.route && "problem" in each.route) each.route = undefined;
        waiting.add(each);
      }
    },

    async announced(id) {
      for (const each of toObject.get(id) ?? []) waiting.add(each);
      for (const each of fromObject.get(id) ?? []) if (each.route && "stream" in each.route) waiting.add(each);
      const link = links.get(id);
      if (!link?.isStopped) return;
      link.isStopped = false;
      waiting.add(link);
      await reviewNeeds(link.ends.from.id);
    },

    accessChanged() {
      for (const each of links.values()) lookAgain(each);
    },

    linkedFrom(ids) {
      const seen = new Set<string>();
      const next = [...ids];
      for (let id = next.pop(); id !== undefined; id = next.pop()) {
        if (seen.has(id)) continue;
        seen.add(id);
        for (const { ends, isDisabled } of fromObject.get(id) ?? []) if (!isDisabled) next.push(ends.to.id);
      }
      for (const id of ids) seen.delete(id);
      return [...seen];
    },

    neededOutputs: (id) => [...(fromObject.get(id) ?? [])].filter(({ isStopped, isDisabled }) => !isStopped && !isDisabled).map(({ ends }) => ends.from.output),

    async happened(id, output, ts, data) {
      if (Date.now() - ts > oldestEvent) return;
      for (const link of [...(fromObject.get(id) ?? [])]) {
        if (link.ends.from.output !== output) continue;
        const route = await usableRoute(link);
        if (route?.isEvent) await give(link, route, data);
      }
    },

    async carry() {
      // Showing something on a link is a change too, but never one that gives a link more to carry.
      for (const link of waiting) {
        waiting.delete(link);
        const route = await usableRoute(link);
        const { from } = link.ends;
        if (!route?.stream) endStream(link);
        if (!route) continue;
        if (route.stream) {
          if (isReachable(from.id)) carryStream(link, route.stream);
          else await say(link, `"${ownerOf(from.id)}" is not connected`);
          continue;
        }
        const value = route.isEvent ? undefined : await read(`${addressOfOutput(from.id, from.output)}.value`);
        if (value === undefined || (link.carried && Bun.deepEquals(link.carried.value, value))) await say(link, undefined);
        else await give(link, route, value);
      }
    },

    stop() {
      for (const timer of reopening) clearTimeout(timer);
    },
  };
}
