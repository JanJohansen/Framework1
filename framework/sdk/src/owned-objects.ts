import { addressOfOutput, applyPatch, callIn, describedConfig, F1Error, isOlder, isRecord, outputIn, parseAddress, problemWithArguments, problemWithValue, readPath, type ClientMessage, type Definition, type EarlierHistory, type HistoryPeriod, type PlainRecord } from "@f1/protocol";
import type { AskedBy, InputListener, ObjectDefinition, TypeReference } from "./define.ts";
import { createOwnedInputs, type InputFunctions, type OwnedInputs } from "./owned-inputs.ts";
import type { IncomingStream, OutgoingStream } from "./streams.ts";
import { isSameData } from "./same-data.ts";
import { createUnsent } from "./unsent.ts";

/** Starts producing the data of an output. What it returns stops it again. */
export type WhileNeeded = () => (() => void) | void;

/** A function for each call. What it accepts has been checked in the editor. */
export type CallFunctions = Record<string, ((given: never, asked: AskedBy) => unknown) | undefined>;

/** Tells what the author knows of an output from before F1 recorded it. */
export type HistoryFunction = (output: string, period: HistoryPeriod) => EarlierHistory | Promise<EarlierHistory>;

/** A function for each stream input or stream output. */
export type StreamFunctions<Stream> = Record<string, ((stream: Stream) => unknown) | undefined>;

/** What comes before the text about a configuration that could not be used. */
const configurationInErrors = "Configuration";

/** What the SDK remembers about an object that this client has announced. */
interface Owned {
  /** Everything the author has said about it, so that it can be announced again. */
  latest: unknown;
  whileNeeded: Record<string, WhileNeeded | undefined>;
  onInput: InputFunctions;
  onCall: CallFunctions;
  onHistory: HistoryFunction | undefined;
  onStreamInput: StreamFunctions<IncomingStream>;
  onStreamOutput: StreamFunctions<OutgoingStream>;
  /** The same as `described` was given, with all changes. */
  described: Described;
  /** Stays when the object is announced again. */
  inputs: OwnedInputs;
  /** Gives the configuration to the author in the same way as the value of an input. Stays too. */
  configuring: OwnedInputs;
  hasOnConfig: boolean;
  /** The configuration that F1 last told. `undefined` until it has, and when the object has none. */
  config: PlainRecord | undefined;
  /** The outputs that the hub has asked for. */
  needed: Set<string>;
  /** Those of them whose production has started, each with what stops it. */
  running: Map<string, (() => void) | undefined>;
  /** The latest value and timestamp of each on-demand state, also when nobody needs it. */
  onDemand: Map<string, PlainRecord>;
  /** When each value without a time from the author was sent, by the clock of F1. */
  sentAt: Map<string, number>;
}

/**
 * Decides what leaves the process from the objects that this client owns. The author always sends, and
 * this holds back events and on-demand values as long as the hub has not asked for them. It sends
 * nothing itself: everything an author writes goes through `announce` or `patch`, which return what is
 * left to send. `start` and `stop` are called when the hub asks for an output and cancels it, and
 * `carryOut` when somebody has asked for something.
 *
 * The exception is what the author does not write: when something that was asked for has failed, or no
 * longer has, `sendErrors` is called with the output `error`. It has the texts of the author too.
 */
export interface OwnedObjects {
  /** Gives each input that has been set to its function. An input that has been removed since is passed over. */
  carryOut(id: string, inputs: PlainRecord): void;
  /** F1 tells the whole configuration, also each time the object is announced. The author is told if it is another one than before. */
  configure(id: string, config: PlainRecord): void;
  configOf(id: string): PlainRecord;
  /** Runs the function of the call that the address leads to. Calls do not wait for each other. Fails with what the caller is to be told. `from` is the client that makes the call. */
  call(address: string, given: PlainRecord, from: string): Promise<unknown>;
  /** Asks the author about the history of an output from before. Fails with what F1 is to be told. */
  history(address: string, period: HistoryPeriod): Promise<EarlierHistory>;
  /** Gives the author a stream for an input or an output, which `connect` connects to. Fails with what whoever opened it is to be told. */
  openStream(address: string, connect: () => Promise<IncomingStream & OutgoingStream>): Promise<void>;
  /** What the hub already needs from an object with this ID is still needed when it is announced again. */
  announce<Data extends object>(id: string, object: Data, described: Described, functions: AuthorFunctions): Data;
  /** To be called after `announce`, when the author has got the object that `whileNeeded` may use. */
  startNeeded(id: string): void;
  /** `described` has the types and the definition if they change. `undefined` when everything was held back. */
  patch<Data extends object>(id: string, changes: Data, described: Described): Data | undefined;
  /** Remembered until `removalDone` is called, or the object is announced again. */
  remove(id: string): void;
  /** The IDs of the removed objects that F1 may still have. */
  removed(): string[];
  /** F1 does not have the object any more. */
  removalDone(id: string): void;
  /** Whether the event is to be sent. If there is no contact, it is kept until there is. */
  happens(id: string, output: string, data: unknown, ts: number | undefined): boolean;
  /** The hub needs the output. Returns the latest value of an on-demand state, and `null` for an event. */
  start(address: string): unknown;
  /** The hub no longer needs the output. */
  stop(address: string): void;
  /** The hub is gone, and needs nothing until it asks again. What the author sends from now on is kept. */
  contactLost(): void;
  /**
   * The hub is back, and has forgotten everything. Returns what announces all objects again, with what has happened to them meanwhile. If the contact is
   * lost before `contactConfirmed`, all of it is returned again the next time.
   */
  contactBack(): ClientMessage[];
  /** The hub has got what `contactBack` returned. Returns what is left to send. */
  contactConfirmed(): ClientMessage[];
  /** There will be no more contact. */
  stopAll(): void;
}

/** The functions that the author gives to `announce`. */
export interface AuthorFunctions {
  whileNeeded: Record<string, WhileNeeded | undefined>;
  onInput: InputFunctions;
  onCall: CallFunctions;
  onConfig: ((config: never) => unknown) | undefined;
  onHistory: HistoryFunction | undefined;
  onStreamInput: StreamFunctions<IncomingStream>;
  onStreamOutput: StreamFunctions<OutgoingStream>;
}

/** What says which values the ports have. In what is sent to F1, there are only names instead of definitions. */
export interface Described {
  type?: readonly TypeReference[];
  definition?: ObjectDefinition | null;
}

/** `now` is what the clock of the hub shows. */
export function createOwnedObjects(sendErrors: (id: string, data: object) => void, now: () => number): OwnedObjects {
  const objects = new Map<string, Owned>();
  const removals = new Set<string>();
  const unsent = createUnsent(now);

  /** All objects as they are now, by ID, to be announced again. The hub has not asked for anything yet. */
  function all(): [id: string, object: PlainRecord][] {
    return [...objects].map(([id, owned]) => {
      const object = withoutInputValues(withoutOnDemandValues(owned.latest));
      return [id, withProblems(owned, object, problemsOf(owned).length > 0)];
    });
  }

  /** The object with the time of each value, also of those that the author gave none. */
  function withTimes(object: PlainRecord, { sentAt }: Owned): PlainRecord {
    if (!isRecord(object.outputs)) return object;
    const outputs = Object.entries(object.outputs).map(([name, output]) => {
      const isWithoutTime = isRecord(output) && output.value !== undefined && output.ts === undefined && sentAt.has(name);
      return [name, isWithoutTime ? { ...output, ts: sentAt.get(name) } : output];
    });
    return { ...object, outputs: Object.fromEntries(outputs) };
  }

  /** Notes when the values that the author gives without a time are sent. `previous` is left out when they are sent also if they are the same. */
  function noteTimes({ sentAt }: Owned, outputs: PlainRecord, previous?: Owned) {
    for (const [name, output] of Object.entries(outputs)) {
      if (!isRecord(output) || output.value === undefined || output.ts !== undefined) continue;
      const earlier = previous?.sentAt.get(name);
      const isSame = earlier !== undefined && isSameData(output.value, readPath(previous!.latest, ["outputs", name, "value"]));
      sentAt.set(name, isSame ? earlier : now());
    }
  }

  function stopAll() {
    for (const owned of objects.values()) {
      stopProducing(owned);
      owned.needed.clear();
    }
  }

  /** Keeps the new values of an object while there is no contact. An on-demand value is not kept, since nobody has asked for it. */
  function keepValues(id: string, { latest, onDemand }: Owned, previous: unknown, names: readonly string[]) {
    for (const name of names) {
      const output = readPath(latest, ["outputs", name]);
      if (isRecord(output) && !onDemand.has(name)) unsent.addValue(id, name, output, readPath(previous, ["outputs", name]));
    }
  }

  function showProblems(id: string) {
    const owned = objects.get(id);
    // It can have been removed while something was still being done.
    if (owned) sendErrors(id, { outputs: { error: errorsOf(owned) } });
  }

  function startProducing(owned: Owned, output: string) {
    if (owned.running.has(output)) return;
    const start = Object.hasOwn(owned.whileNeeded, output) ? owned.whileNeeded[output] : undefined;
    owned.running.set(output, callAuthor(start) ?? undefined);
  }

  function stopProducing({ running }: Owned) {
    for (const stop of running.values()) callAuthor(stop);
    running.clear();
  }

  /** Remembers the on-demand values in the data, and returns the data without those that nobody needs. */
  function holdBack<Data extends object>(owned: Owned, data: Data): Data {
    if (!("outputs" in data) || !isRecord(data.outputs)) return data;
    const outputs: PlainRecord = {};
    for (const [name, output] of Object.entries(data.outputs)) {
      const toSend = isRecord(output) ? holdBackOutput(owned, name, output) : output;
      if (toSend === null) owned.onDemand.delete(name);
      if (toSend !== undefined) outputs[name] = toSend;
    }
    return { ...data, outputs };
  }

  /** `undefined` when there is nothing left to send. */
  function holdBackOutput({ onDemand, needed }: Owned, name: string, output: PlainRecord): PlainRecord | undefined {
    const latest = onDemand.get(name);
    const isOnDemand = output.onDemand === undefined ? latest !== undefined : output.onDemand === true;
    if (!isOnDemand) {
      onDemand.delete(name);
      // A state that is no longer on demand is always sent, so the hub needs the value it did not get.
      return latest ? { ...latest, ...output } : output;
    }
    const { value, ts, ...rest } = output;
    onDemand.set(name, latestOf(latest ?? {}, value, ts));
    if (needed.has(name)) return output;
    return Object.keys(rest).length > 0 ? rest : undefined;
  }

  return {
    announce(id, given, described, { whileNeeded, onInput, onCall, onConfig, onHistory, onStreamInput, onStreamOutput }) {
      const inputs = { ...availableIn(onInput), ...availableIn(onStreamInput), ...namesIn(given, "inputs") };
      const calls = { ...availableIn(onCall), ...namesIn(given, "calls") };
      requireFunctions(id, { inputs, calls }, { onInput, onCall, onStreamInput });
      const object = { ...given, ...(!isEmpty(inputs) && { inputs }), ...(!isEmpty(calls) && { calls }) };
      const previous = objects.get(id);
      if (previous) stopProducing(previous);
      const owned: Owned = {
        latest: withChanges(undefined, object),
        whileNeeded,
        onInput,
        onCall,
        onHistory,
        onStreamInput,
        onStreamOutput,
        described,
        inputs: previous?.inputs ?? createOwnedInputs(() => showProblems(id)),
        configuring: previous?.configuring ?? createOwnedInputs(() => showProblems(id)),
        hasOnConfig: onConfig !== undefined,
        config: undefined,
        needed: previous?.needed ?? new Set(),
        running: new Map(),
        onDemand: new Map(),
        sentAt: new Map(),
      };
      noteTimes(owned, namesIn(object, "outputs"), previous);
      describeInputs(owned);
      owned.configuring.describe({ onInput: { [configurationInErrors]: onConfig && checkedConfiguration(owned, onConfig) }, valueTypeOf: () => undefined });
      if (previous) forgetProblems(owned, previous.latest);
      objects.set(id, owned);
      removals.delete(id);
      if (previous && unsent.hasObject(id)) keepValues(id, owned, previous.latest, Object.keys(namesIn(object, "outputs")));
      else if (!unsent.hasObject(id)) unsent.addObject(id, withTimes(withoutInputValues(withoutOnDemandValues(owned.latest)), owned));
      return withProblems(owned, holdBack(owned, object), problemsOf(owned).length > 0);
    },
    carryOut(id, inputs) {
      for (const [name, input] of Object.entries(inputs)) {
        const owned = objects.get(id);
        const isAvailable = readPath(owned?.latest, ["inputs", name]) !== undefined;
        if (isAvailable && isRecord(input)) owned!.inputs.carryOut(name, input.value);
      }
    },
    configure(id, config) {
      const owned = objects.get(id);
      if (!owned || isSameData(owned.config, config)) return;
      owned.config = config;
      if (owned.hasOnConfig) owned.configuring.carryOut(configurationInErrors, structuredClone(config));
    },
    configOf: (id) => objects.get(id)?.config ?? {},
    async call(address, given, from) {
      const { id, path } = parseAddress(address);
      const owned = objects.get(id);
      const name = callIn(path);
      // It can have been removed while the call was on its way.
      const isAvailable = name !== undefined && readPath(owned?.latest, ["calls", name]) !== undefined;
      if (!isAvailable) throw new F1Error("not-found", `"${address}" does not exist right now`);
      const description = definitionsOf(owned!).map(({ calls }) => calls?.[name]).find((call) => call !== undefined);
      const problem = description && problemWithArguments(description, given);
      if (problem !== undefined) throw new F1Error("invalid", problem);
      try {
        const result = await (owned!.onCall[name] as (given: PlainRecord, asked: AskedBy) => unknown)(given, { from });
        // A function can return something by accident, such as `() => list.push(1)`.
        return description && description.result === undefined ? null : result;
      } catch (error) {
        // Also for an F1Error. That something else was offline does not mean that nothing has happened here.
        throw new F1Error("failed", error instanceof Error ? error.message : String(error));
      }
    },
    async history(address, period) {
      const { id, path } = parseAddress(address);
      const output = outputIn(path);
      const { onHistory } = objects.get(id) ?? {};
      if (onHistory === undefined || output === undefined) throw new F1Error("not-found", `"${address}" has no history from before`);
      return onHistory(output, period);
    },
    async openStream(address, connect) {
      const { id, path } = parseAddress(address);
      const owned = objects.get(id);
      const [part, name = ""] = path;
      const functions = part === "inputs" ? owned?.onStreamInput : owned?.onStreamOutput;
      const start = functions && Object.hasOwn(functions, name) ? functions[name] : undefined;
      if (!start) throw new F1Error("not-found", `"${address}" does not exist right now`);
      const stream = await connect();
      try {
        await (start as (stream: IncomingStream & OutgoingStream) => unknown)(stream);
      } catch (error) {
        stream.close();
        throw new F1Error("failed", error instanceof Error ? error.message : String(error));
      }
    },
    startNeeded(id) {
      const owned = objects.get(id);
      for (const output of owned?.needed ?? []) startProducing(owned!, output);
    },
    patch(id, changes, { type, definition }) {
      const owned = objects.get(id);
      if (!owned) return changes;
      requireFunctions(id, { inputs: namesIn(changes, "inputs"), calls: namesIn(changes, "calls") }, owned);
      const previous = owned.latest;
      owned.latest = withChanges(previous, changes);
      noteTimes(owned, namesIn(changes, "outputs"));
      if (type) owned.described = { ...owned.described, type };
      if (definition !== undefined) {
        owned.described = { ...owned.described, definition: applyPatch(owned.described.definition, definition) as ObjectDefinition | undefined };
      }
      const toSend = withProblems(owned, holdBack(owned, changes), forgetProblems(owned, previous));
      keepValues(id, owned, previous, Object.keys(namesIn(changes, "outputs")));
      const isHeldBack = Object.keys(toSend).every((part) => part === "outputs") && "outputs" in toSend && isEmpty(toSend.outputs);
      return isHeldBack && !isEmpty((changes as PlainRecord).outputs) ? undefined : toSend;
    },
    remove(id) {
      const owned = objects.get(id);
      if (!owned) return;
      objects.delete(id);
      unsent.removeObject(id);
      removals.add(id);
      stopProducing(owned);
    },
    removed: () => [...removals],
    removalDone: (id) => void removals.delete(id),
    happens(id, output, data, ts) {
      if (objects.get(id)?.needed.has(output)) return true;
      unsent.addEvent(id, output, data, ts);
      return false;
    },
    contactLost() {
      const needed = [...objects].flatMap(([id, owned]) => [...owned.needed].map((output) => addressOfOutput(id, output)));
      unsent.begin(all().map(([id, object]) => [id, withTimes(object, objects.get(id)!)]), needed);
      stopAll();
    },
    contactBack: () => unsent.messages(all()),
    contactConfirmed: unsent.done,
    start(address) {
      const { id, path } = parseAddress(address);
      const owned = objects.get(id);
      const output = outputIn(path);
      if (!owned || output === undefined) throw new F1Error("not-found", `"${address}" does not exist`);
      // Needed before production starts, so that what it sends at once is not dropped.
      owned.needed.add(output);
      startProducing(owned, output);
      return owned.onDemand.get(output) ?? null;
    },
    stop(address) {
      const { id, path } = parseAddress(address);
      const owned = objects.get(id);
      const output = outputIn(path);
      if (!owned || output === undefined) return;
      const stop = owned.running.get(output);
      owned.needed.delete(output);
      owned.running.delete(output);
      callAuthor(stop);
    },
    stopAll,
  };
}

function describeInputs(owned: Owned): void {
  owned.inputs.describe({
    onInput: owned.onInput,
    valueTypeOf: (input) => definitionsOf(owned).map(({ inputs }) => inputs?.[input]?.valueType).find((valueType) => valueType !== undefined),
  });
}

/**
 * The function that the author has given for the configuration, called only with values that fit their descriptions. F1 refuses the others, but a field can be
 * described in another way after its value was set. What the function says is wrong is shown to everybody, so secret texts are taken out of it.
 */
function checkedConfiguration(owned: Owned, onConfig: (config: never) => unknown): InputListener<never> {
  return async (config: PlainRecord) => {
    const definitions = definitionsOf(owned) as Definition[];
    const described = describedConfig({ type: Object.keys(definitions) }, (place) => definitions[Number(place)]);
    try {
      for (const [name, { valueType, name: title = name }] of Object.entries(described)) {
        const problem = config[name] === undefined ? undefined : problemWithValue(valueType, config[name]);
        if (problem !== undefined) throw new Error(`${title}: ${problem}`);
      }
      await onConfig(config as never);
    } catch (error) {
      const secrets = Object.keys(described).filter((name) => described[name]!.secret).map((name) => config[name]);
      const text = error instanceof Error ? error.message : String(error);
      throw new Error(secrets.reduce<string>((shown, secret) => (typeof secret === "string" && secret !== "" ? shown.replaceAll(secret, "•••") : shown), text));
    }
  };
}

/** What the author has said about the ports. Nothing is known about a type that is only a name. */
function definitionsOf({ described: { type = [], definition } }: Owned): ObjectDefinition[] {
  return [...type.filter((reference) => typeof reference !== "string"), ...(definition ? [definition] : [])];
}

/**
 * Forgets the texts about inputs that have been removed, or whose output has got a new value: a lamp that is
 * turned on at the wall must not keep saying that it could not be. Returns whether there were any.
 */
function forgetProblems({ inputs, latest }: Owned, previous: unknown): boolean {
  const removed = Object.keys(namesIn(previous, "inputs")).filter((name) => readPath(latest, ["inputs", name]) === undefined);
  const renewed = Object.keys(namesIn(latest, "outputs")).filter((name) => {
    const path = ["outputs", name, "value"];
    const value = readPath(latest, path);
    return value !== undefined && !isSameData(value, readPath(previous, path));
  });
  // Every one of them has to be called.
  const hadProblem = [...removed.map(inputs.remove), ...renewed.map(inputs.forget)];
  return hadProblem.includes(true);
}

function namesIn(object: unknown, part: "inputs" | "outputs" | "calls"): PlainRecord {
  const ports = readPath(object, [part]);
  return isRecord(ports) ? ports : {};
}

/** The texts of the author, and then those about inputs and the configuration. */
function errorsOf(owned: Owned): { value: unknown[] } {
  const own = readPath(owned.latest, ["outputs", "error", "value"]);
  return { value: [...(Array.isArray(own) ? own : []), ...problemsOf(owned)] };
}

function problemsOf({ inputs, configuring }: Owned): string[] {
  return [...inputs.problems(), ...configuring.problems()];
}

/**
 * Adds the texts about inputs when the author sends the output `error`, or when they have changed. They have
 * no timestamp, since the one of the author says nothing about when an input failed.
 */
function withProblems<Data extends object>(owned: Owned, data: Data, haveChanged: boolean): Data {
  const given = readPath(data, ["outputs", "error"]);
  const isGiven = Array.isArray(readPath(given, ["value"]));
  // An error with the wrong form is sent as it is, so that F1 can say what is wrong with it.
  const isWrong = given !== undefined && !isGiven;
  if (isWrong || !(haveChanged || isGiven) || (Object.keys(owned.onInput).length === 0 && !owned.hasOnConfig)) return data;
  return { ...data, outputs: { ...namesIn(data, "outputs"), error: errorsOf(owned) } };
}

/** The object after the author has changed it. It is a copy, since the author may change the data afterwards. */
function withChanges(object: unknown, changes: object): unknown {
  const patch = JSON.parse(JSON.stringify(changes)) as PlainRecord;
  if (!isRecord(patch.outputs)) return applyPatch(object, patch);
  const outputs = Object.entries(patch.outputs).map(([name, output]) => [name, withOwnTimestamp(readPath(object, ["outputs", name]), output)]);
  return applyPatch(object, { ...patch, outputs: Object.fromEntries(outputs) });
}

/** A new value does not have the time of the one before, and an older one does not replace it. */
function withOwnTimestamp(current: unknown, output: unknown): unknown {
  if (!isRecord(output) || output.value === undefined) return output;
  const { value, ts, ...rest } = output;
  if (ts === undefined) return { ...output, ts: null };
  return isOlder(output, current) ? rest : output;
}

function withoutOnDemandValues(object: unknown): PlainRecord {
  const { outputs, ...others } = object as PlainRecord;
  if (!isRecord(outputs)) return others;
  const toSend = Object.entries(outputs).map(([name, output]) => {
    if (!isRecord(output) || output.onDemand !== true) return [name, output];
    const { value, ts, ...rest } = output;
    return [name, rest];
  });
  return { ...others, outputs: Object.fromEntries(toSend) };
}

/** The hub knows what was last asked for, which can be something else than the author once corrected it to. */
function withoutInputValues(object: PlainRecord): PlainRecord {
  if (!isRecord(object.inputs)) return object;
  return { ...object, inputs: Object.fromEntries(Object.keys(object.inputs).map((name) => [name, {}])) };
}

/** The ports that the author has given a function for, as they are when nothing else is said about them. */
function availableIn(functions: Record<string, unknown>): PlainRecord {
  return Object.fromEntries(Object.keys(functions).filter((name) => functions[name] !== undefined).map((name) => [name, {}]));
}

/** An input or a call that nobody carries out would accept everything and do nothing. */
function requireFunctions(id: string, { inputs, calls }: Record<"inputs" | "calls", PlainRecord>, { onInput, onCall, onStreamInput }: Pick<AuthorFunctions, "onInput" | "onCall" | "onStreamInput">): void {
  const missingIn = (ports: PlainRecord, functions: Record<string, unknown>) => {
    return Object.keys(ports).find((name) => ports[name] !== null && !(Object.hasOwn(functions, name) && functions[name]));
  };
  const input = missingIn(inputs, { ...onInput, ...onStreamInput });
  if (input !== undefined) throw new F1Error("invalid", `The input "${input}" of "${id}" needs a function in onInput, or in onStreamInput if it takes a stream`);
  const call = missingIn(calls, onCall);
  if (call !== undefined) throw new F1Error("invalid", `The call "${call}" of "${id}" needs a function in onCall`);
}

/** The timestamp says when the value was measured, since it may be sent much later. */
function latestOf(latest: PlainRecord, value: unknown, ts: unknown): PlainRecord {
  if (value === undefined) return latest;
  if (isOlder({ ts }, latest)) return latest;
  return { value: applyPatch(latest.value, value), ts: ts ?? Date.now() };
}

function isEmpty(value: unknown): boolean {
  return isRecord(value) && Object.keys(value).length === 0;
}

/** A mistake in what the author wrote must not disturb the connection. */
function callAuthor<Result>(run: (() => Result) | undefined): Result | undefined {
  try {
    return run?.();
  } catch (error) {
    console.error(error);
    return undefined;
  }
}
