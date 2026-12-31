import { F1Error, outputIn, parseAddress, type EarlierHistory, type History, type HistoryPeriod, type LiveObject, type ObjectPatch, type StreamFormat } from "@f1/protocol";
import type { ConnectionState, ErrorSource } from "./connection.ts";
import type { AnnouncedOutputs, CallListeners, ChangedCalls, ChangedInputs, ChangedOutputs, Configuration, EventData, EventName, InputListeners, ObjectDefinition, OutputName, StreamInputListeners, StreamOutputListeners, TypeReference } from "./define.ts";
import type { Described } from "./describe.ts";
import type { HistoryRequest } from "./history.ts";
import type { WhileNeeded } from "./owned-objects.ts";
import type { PluginObject } from "./own-plugin.ts";
import type { Match, ObjectQuery, QuerySubscription } from "./queries.ts";
import type { IncomingStream, OutgoingStream } from "./streams.ts";
import type { Subscription } from "./subscriptions.ts";

/** The whole object for an ID. What a part contains is not known. */
export type DataAt<Address extends string> = string extends Address
  ? unknown
  : Address extends `${string}:${string}`
    ? unknown
    : LiveObject;

/**
 * What an owner says about an object. With definitions as types, TypeScript refuses ports that the
 * object does not have, and values that do not fit.
 */
export interface Announcement<Types extends readonly TypeReference[] = readonly string[], Own extends ObjectDefinition = ObjectDefinition> {
  type: Types;
  name?: string;
  description?: string;
  tags?: Record<string, string[]>;
  /**
   * Whether F1 saves the object with its values. It is then there after a restart of F1, offline until you announce it again, which replaces all of it. Read
   * what was saved with `get` before that, if the values matter, and remove what you no longer want, since a persistent object never disappears by itself.
   */
  persist?: boolean;
  /**
   * Only for a link, which has the type `link@1`: the address of the output that it begins at, such as `hue/switch-1:outputs.on`, and of the input or the
   * call that it ends at, such as `hue/lamp-3:inputs.on`. F1 carries the data, and says in the output `error` why it cannot.
   */
  from?: string;
  to?: string;
  /** Ports that this object has in addition to those of its types. */
  definition?: Own;
  outputs?: NoInfer<AnnouncedOutputs<Types, Own>>;
  /**
   * For outputs that cost something to produce. The function runs when the first subscriber comes, and
   * the one it returns when the last has gone. Only for events and on-demand states, since other states
   * are always sent.
   */
  whileNeeded?: NoInfer<{ [Name in OutputName<Types, Own>]?: WhileNeeded }>;
  /** Called with the value when somebody has asked for one. The object has the inputs that it has a function for. */
  onInput?: NoInfer<InputListeners<Types, Own>>;
  /**
   * Called with the arguments when somebody makes the call. What it returns, or its promise, is the result, and
   * when it throws, the caller gets the text. The object has the calls that it has a function for.
   */
  onCall?: NoInfer<CallListeners<Types, Own>>;
  /**
   * Called when somebody has a stream for an input. The object has the stream inputs that it has a function for. There is one at a time for each input, and the next
   * comes after it has ended. When it throws, the sender gets the text.
   */
  onStreamInput?: NoInfer<StreamInputListeners<Types, Own>>;
  /**
   * Called when somebody needs a stream from an output, once for each format, however many receive it. Send until `onClosed` of the stream, which comes when the last
   * receiver has left. When it throws, the receiver gets the text.
   */
  onStreamOutput?: NoInfer<StreamOutputListeners<Types, Own>>;
  /**
   * Called with the whole configuration, with the defaults filled in: once when F1 has got the object, and each time it has changed. It is not called
   * for an object without configuration. When it throws, the text is in the output `error` until a later configuration succeeds.
   */
  onConfig?: NoInfer<(config: Configuration<Types, Own>) => unknown>;
  /**
   * For an owner that knows how its outputs were before F1 recorded them, such as from another system. Called with the name of an output that is recorded and a time in
   * which F1 knows nothing of it, one at a time. The answer can stop before the end of that time, with `to`, and F1 then asks about the rest. Throw an `F1Error` with
   * the code `not-found` when there is nothing to know of that output. After any other error, F1 asks again later.
   */
  onHistory?(output: string, period: HistoryPeriod): EarlierHistory | Promise<EarlierHistory>;
  /** Only for what is special from the start: `null` for an input that cannot be used yet, or the value that it has. */
  inputs?: NoInfer<ChangedInputs<Types, Own>>;
  /** Only for a call that cannot be made yet, with `null`. */
  calls?: NoInfer<ChangedCalls<Types, Own>>;
}

/** Only what is given changes, and `null` removes a part. */
export interface Changes<Types extends readonly TypeReference[] = readonly string[], Own extends ObjectDefinition = ObjectDefinition> {
  type?: readonly TypeReference[];
  name?: string | null;
  description?: string | null;
  tags?: Record<string, string[] | null> | null;
  definition?: ObjectDefinition | null;
  /** A value corrects an input, `null` removes one that cannot be used right now, and `{}` returns it. */
  inputs?: ChangedInputs<Types, Own>;
  /** `null` removes a call that cannot be made right now, and `{}` returns it. */
  calls?: ChangedCalls<Types, Own>;
  outputs?: ChangedOutputs<Types, Own>;
}

/** What an owner uses to change an object it has announced. */
export interface OwnedObject<Types extends readonly TypeReference[] = readonly string[], Own extends ObjectDefinition = ObjectDefinition> {
  readonly id: string;
  /** What F1 last told about the configuration. It is empty until F1 has answered, so use `onConfig` for what is needed from the start. */
  readonly config: Partial<Configuration<Types, Own>>;
  patch(changes: Changes<Types, Own>): void;
  /** Sends an event, if anybody subscribes to it or it is recorded. */
  emit<Name extends EventName<Types, Own>>(output: Name, ...data: EventData<Types, Own, Name>): void;
  /** The same for something that is told about later. `ts` is when it happened, in milliseconds since 1970 in UTC. */
  emitAt<Name extends EventName<Types, Own>>(ts: number, output: Name, ...data: EventData<Types, Own, Name>): void;
  remove(): void;
}

/** The arguments of a call, by their names. */
export interface CallArguments {
  readonly [name: string]: unknown;
  /** How long to wait for the result, in milliseconds. The owner gets it too. Without it, there is no limit. */
  readonly f1Timeout?: number;
}

export type ErrorListener = (error: F1Error, source: ErrorSource) => void;

/**
 * Everything a program can do with F1, and what decides how long its subscriptions live. `connect`
 * returns the outermost scope, and `scope()` makes one inside another. Give each part of a program that
 * comes and goes, such as a component or a script, a scope of its own, and close it when the part is
 * gone. Its subscriptions and listeners then end with it, and nothing has to be cancelled by hand.
 */
export interface Scope {
  /** What F1 knows this client as. The IDs of its objects begin with it, and `client/<name>` is the object that F1 has for the client. */
  readonly name: string;
  /**
   * Creates an object owned by this client. The name is the ID without the client's own name. The
   * object belongs to the client, and stays when the scope is closed.
   */
  announce<const Types extends readonly TypeReference[], const Own extends ObjectDefinition = {}>(
    name: string,
    object: Announcement<Types, Own>,
  ): OwnedObject<Types, Own>;
  /** The plugin's own object. Only a plugin that F1 has started has one. */
  readonly plugin: PluginObject;
  get<Address extends string>(address: Address): Promise<DataAt<Address>>;
  /** What has been recorded of an output, such as `hue/lamp-3:outputs.on`. It can also be read when the object is gone. */
  get(address: string, options: { history: HistoryRequest }): Promise<History>;
  /** The objects that match the query, by their ID. */
  get(query: ObjectQuery): Promise<Record<string, Match<unknown, never>>>;
  /**
   * What an object has: the outputs, inputs and calls that its types and its own definition describe, whether or not the object
   * has them right now. Fails with `not-found` for an object that does not exist. Nothing is subscribed to.
   */
  describe(id: string): Promise<Described>;
  /** Subscriptions to the same address share one at the hub, in whatever scope they are. */
  subscribe<Address extends string>(address: Address): Subscription<DataAt<Address>>;
  /**
   * Follows an output together with what has been recorded of it. `data.entries` holds the earlier entries, and gets each new one. An output
   * that is not recorded has only what happens from now on.
   */
  subscribe(address: string, options: { history: HistoryRequest }): Subscription<History>;
  /**
   * Follows all objects that match the query. `parts` are paths, such as `outputs.on`, of what is wanted
   * from each of them in addition to the basic information.
   */
  subscribe<const Types extends TypeReference | readonly TypeReference[] = string, const Part extends string = never>(
    query: ObjectQuery<Types>,
    parts?: readonly Part[],
  ): QuerySubscription<Types, Part>;
  /**
   * Changes only what is given, and waits until the hub has accepted it. `null` removes the object. Only the
   * owner can do it, except that everybody can ask for something with `{ inputs: { on: { value: true } } }`.
   * It has then been passed on to the owner, and the outputs of the object show what came of it.
   */
  patch(id: string, changes: ObjectPatch | null): Promise<void>;
  /**
   * Asks an object to do something, and waits for the result, which is `null` if there is none. The address is
   * that of the call, such as `hue/lamp-3:calls.blink`. After `failed`, the owner has tried. After
   * `result-unknown` and `timeout`, nobody knows whether anything has happened. After any other error, nothing has.
   */
  call(address: string, given?: CallArguments): Promise<unknown>;
  /**
   * Receives a stream from an output, such as `camera/door:outputs.video`. `formats` are those that you can use, with the best first, and without them you take any.
   * It ends with the scope, and when the source or the connection has gone. Open it again then, if you still need it.
   */
  receiveStream(address: string, formats?: readonly StreamFormat[]): Promise<IncomingStream>;
  /** Sends a stream to an input, such as `speaker/kitchen:inputs.audio`. Fails with `busy` while somebody else sends to it. */
  sendStream(address: string, formats?: readonly StreamFormat[]): Promise<OutgoingStream>;
  /**
   * Tells about errors that nobody waits for, such as an announced object that is refused. They are
   * written to the console as long as there is no listener.
   */
  onError(listener: ErrorListener): void;
  /**
   * Whether there is a connection to F1. While it is not `connected`, subscriptions keep their data, `get`
   * and `patch` fail with `offline`, and what is announced or changed is sent when the connection is back.
   */
  readonly connection: ConnectionState;
  /** Called each time `connection` has changed. */
  onConnection(listener: (state: ConnectionState) => void): void;
  /** Makes a scope inside this one. */
  scope(): Scope;
  /** Cancels the subscriptions, removes the listeners and closes the scopes inside this one. */
  close(): void;
}

/** What the scopes of a program share. */
export interface SharedClient {
  readonly name: string;
  announce(name: string, object: Announcement<readonly TypeReference[]>): OwnedObject;
  readonly plugin: PluginObject;
  get(target: string | ObjectQuery, options?: { history?: HistoryRequest }): Promise<unknown>;
  describe(id: string): Promise<Described>;
  /** `given` holds the parts for a query, and `history` for an address. */
  subscribe(target: string | ObjectQuery, given?: readonly string[] | { history: HistoryRequest }): Subscription<unknown>;
  patch(id: string, changes: ObjectPatch | null): Promise<void>;
  call(address: string, given?: CallArguments): Promise<unknown>;
  openStream(address: string, formats: readonly StreamFormat[] | undefined): Promise<IncomingStream & OutgoingStream>;
  readonly connection: ConnectionState;
  /** Returns what removes the listener. */
  addConnectionListener(listener: (state: ConnectionState) => void): () => void;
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

  async function openStream(address: string, formats: readonly StreamFormat[] | undefined) {
    requireOpen();
    const stream = await client.openStream(address, formats);
    // The scope can have been closed while the stream was being opened.
    if (isClosed) {
      stream.close();
      throw new F1Error("invalid", "The scope has been closed");
    }
    stream.onClosed(endWithScope(stream.close));
    return stream;
  }

  return {
    name: client.name,
    // What was checked in the editor makes no difference to what is sent.
    announce: client.announce as Scope["announce"],
    plugin: client.plugin,
    get: client.get as Scope["get"],
    describe: client.describe,
    subscribe: ((target, given) => {
      requireOpen();
      const subscription = client.subscribe(target, given);
      subscription.cancel = endWithScope(subscription.cancel);
      return subscription;
    }) as SharedClient["subscribe"] as Scope["subscribe"],
    patch: client.patch,
    call: client.call,
    async receiveStream(address, formats) {
      if (outputIn(parseAddress(address).path) === undefined) throw new F1Error("invalid", `"${address}" is not the address of an output`);
      return openStream(address, formats);
    },
    async sendStream(address, formats) {
      if (parseAddress(address).path[0] !== "inputs") throw new F1Error("invalid", `"${address}" is not the address of an input`);
      return openStream(address, formats);
    },
    onError(listener) {
      requireOpen();
      endWithScope(client.addErrorListener(listener));
    },
    get connection() {
      return client.connection;
    },
    onConnection(listener) {
      requireOpen();
      endWithScope(client.addConnectionListener(listener));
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
