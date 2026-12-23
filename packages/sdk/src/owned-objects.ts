import { applyPatch, F1Error, isOlder, isRecord, outputIn, parseAddress, readPath, type PlainRecord } from "@f1/protocol";
import type { InputListener } from "./define.ts";

/** Starts producing the data of an output. What it returns stops it again. */
export type WhileNeeded = () => (() => void) | void;

/** A function for each input. What it accepts has been checked in the editor. */
export type InputFunctions = Record<string, InputListener<never> | undefined>;

/** What the SDK remembers about an object that this client has announced. */
interface Owned {
  /** Everything the author has said about it, so that it can be announced again. */
  latest: unknown;
  whileNeeded: Record<string, WhileNeeded | undefined>;
  onInput: InputFunctions;
  /** The outputs that the hub has asked for. */
  needed: Set<string>;
  /** Those of them whose production has started, each with what stops it. */
  running: Map<string, (() => void) | undefined>;
  /** The latest value and timestamp of each on-demand state, also when nobody needs it. */
  onDemand: Map<string, PlainRecord>;
}

/**
 * Decides what leaves the process from the objects that this client owns. The author always sends, and
 * this holds back events and on-demand values as long as the hub has not asked for them. It sends
 * nothing itself: everything an author writes goes through `announce` or `patch`, which return what is
 * left to send. `start` and `stop` are called when the hub asks for an output and cancels it, and
 * `carryOut` when somebody has asked for something.
 */
export interface OwnedObjects {
  /** Gives each input that has been set to its function. An input that has been removed since is passed over. */
  carryOut(id: string, inputs: PlainRecord): void;
  /** What the hub already needs from an object with this ID is still needed when it is announced again. */
  announce<Data extends object>(id: string, object: Data, functions: AuthorFunctions): Data;
  /** To be called after `announce`, when the author has got the object that `whileNeeded` may use. */
  startNeeded(id: string): void;
  /** `undefined` when everything was held back. */
  patch<Data extends object>(id: string, changes: Data): Data | undefined;
  /** Remembered until `removalDone` is called, or the object is announced again. */
  remove(id: string): void;
  /** The IDs of the removed objects that F1 may still have. */
  removed(): string[];
  /** F1 does not have the object any more. */
  removalDone(id: string): void;
  /** All objects as they are now, by ID, to be announced again. The hub has not asked for anything yet. */
  all(): [id: string, object: PlainRecord][];
  isNeeded(id: string, output: string): boolean;
  /** The hub needs the output. Returns the latest value of an on-demand state, and `null` for an event. */
  start(address: string): unknown;
  /** The hub no longer needs the output. */
  stop(address: string): void;
  /** The hub is gone, and needs nothing until it asks again. */
  stopAll(): void;
}

/** The functions that the author gives to `announce`. */
export interface AuthorFunctions {
  whileNeeded: Record<string, WhileNeeded | undefined>;
  onInput: InputFunctions;
}

export function createOwnedObjects(): OwnedObjects {
  const objects = new Map<string, Owned>();
  const removals = new Set<string>();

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
    announce(id, given, { whileNeeded, onInput }) {
      const names = Object.keys(onInput).filter((name) => onInput[name] !== undefined);
      const available = Object.fromEntries(names.map((name) => [name, {}]));
      const inputs = { ...available, ...("inputs" in given && isRecord(given.inputs) ? given.inputs : {}) };
      requireFunctions(id, inputs, onInput);
      const object = Object.keys(inputs).length > 0 ? { ...given, inputs } : given;
      const previous = objects.get(id);
      if (previous) stopProducing(previous);
      const latest = withChanges(undefined, object);
      const owned: Owned = { latest, whileNeeded, onInput, needed: previous?.needed ?? new Set(), running: new Map(), onDemand: new Map() };
      objects.set(id, owned);
      removals.delete(id);
      return holdBack(owned, object);
    },
    carryOut(id, inputs) {
      for (const [name, input] of Object.entries(inputs)) {
        const owned = objects.get(id);
        const isAvailable = readPath(owned?.latest, ["inputs", name]) !== undefined;
        if (!isAvailable || !isRecord(input)) continue;
        const run = async () => (owned!.onInput[name] as InputListener<unknown>)(input.value);
        run().catch(console.error);
      }
    },
    startNeeded(id) {
      const owned = objects.get(id);
      for (const output of owned?.needed ?? []) startProducing(owned!, output);
    },
    patch(id, changes) {
      const owned = objects.get(id);
      if (!owned) return changes;
      if ("inputs" in changes && isRecord(changes.inputs)) requireFunctions(id, changes.inputs, owned.onInput);
      owned.latest = withChanges(owned.latest, changes);
      const toSend = holdBack(owned, changes);
      const isHeldBack = Object.keys(changes).every((part) => part === "outputs") && "outputs" in toSend && isEmpty(toSend.outputs);
      return isHeldBack && !isEmpty((changes as PlainRecord).outputs) ? undefined : toSend;
    },
    remove(id) {
      const owned = objects.get(id);
      if (!owned) return;
      objects.delete(id);
      removals.add(id);
      stopProducing(owned);
    },
    removed: () => [...removals],
    removalDone: (id) => void removals.delete(id),
    all: () => [...objects].map(([id, { latest }]) => [id, withoutInputValues(withoutOnDemandValues(latest))]),
    isNeeded: (id, output) => objects.get(id)?.needed.has(output) ?? false,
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
    stopAll() {
      for (const owned of objects.values()) {
        stopProducing(owned);
        owned.needed.clear();
      }
    },
  };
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

/** An input that nobody carries out would accept everything and do nothing. */
function requireFunctions(id: string, inputs: PlainRecord, onInput: InputFunctions): void {
  const missing = Object.keys(inputs).find((name) => inputs[name] !== null && !(Object.hasOwn(onInput, name) && onInput[name]));
  if (missing !== undefined) throw new F1Error("invalid", `The input "${missing}" of "${id}" needs a function in onInput`);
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
