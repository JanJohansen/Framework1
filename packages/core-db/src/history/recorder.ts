import { addressOfOutput, describedConfig, F1Error, isRecord, outputIn, parseAddress, recordingDecision, type Definition, type History, type HistoryRequest, type LiveObject, type OutputDefinition, type ValueGroup, type PlainRecord } from "@f1/protocol";
import { isTypeId } from "../type-objects.ts";
import type { HistoryForm } from "./compacting.ts";
import type { HistoryKeeper } from "./history-keeper.ts";
import type { PolicyAges } from "./storage.ts";

/** What is said instead of a policy about a port that is not recorded. */
export const notRecorded = "off";

const valueGroupByType: Readonly<Record<string, Exclude<ValueGroup, "event">>> = { "number@1": "number", "boolean@1": "boolean", "enum@1": "choice", "string@1": "text" };

/** How each value group can be compacted. */
const formByValueGroup: Readonly<Record<ValueGroup, HistoryForm>> = { number: "number", boolean: "choice", choice: "choice", event: "event", text: "other", other: "other" };

/** The policy for each value group. */
type PolicyName = "numbers" | "choices" | "texts";
const policyByValueGroup: Readonly<Record<Exclude<ValueGroup, "event">, PolicyName>> = { number: "numbers", boolean: "choices", choice: "choices", text: "texts", other: "texts" };

/** How an output is recorded. */
interface Recorded {
  readonly policy: string;
  readonly form: HistoryForm;
  readonly ages: PolicyAges;
  /** Whether it is an event, or a state whose value is sent only when it is asked for. */
  readonly isAskedFor: boolean;
}

/**
 * Decides what is recorded, and passes it on to the keeper of history. The Core DB tells it about every change to an object. It
 * looks up how each output is recorded only when something that decides it has changed.
 */
export interface Recorder {
  /**
   * The object has changed, is new, or is gone. `before` is how it was, and `data` is what changed, or `null`. Returns the IDs of other objects of which other events
   * and on-demand states have to be asked for now, since the object is a type or a policy that they use.
   */
  changed(id: string, before: LiveObject | undefined, data: PlainRecord | null): string[];
  /** An event has happened, or an on-demand state has a value. Neither of them is kept in the object. */
  happened(id: string, output: string, ts: number, data: unknown): void;
  /** The events and on-demand states of the object that are recorded, so that the owner has to send them all the time. */
  askedFor(id: string): string[];
  /** The policy of each output that is recorded now, by its address. */
  policies(): Map<string, string>;
  /** What the values of an output are like, or `undefined` when its object is gone or does not have it. */
  valueGroupOf(address: string): ValueGroup | undefined;
  /** Fails if what is chosen has the wrong form. */
  checkChoices(id: string, choices: unknown): void;
  read(address: string, request: HistoryRequest): Promise<History>;
}

export function createRecorder(objects: ReadonlyMap<string, LiveObject>, keeper: HistoryKeeper): Recorder {
  /** How the outputs of each object are recorded, by their names. Only those that are. */
  const recorded = new Map<string, Map<string, Recorded>>();

  function findType(name: string): Definition | undefined {
    return objects.get(`type/${name}`)?.definition;
  }

  /** The ages of a policy, or `undefined` if there is no such policy. */
  function agesOf(policy: string): PolicyAges | undefined {
    const object = objects.get(`policy/${policy}`);
    if (!object) return undefined;
    const ageOf = (field: string) => {
      const age = object.config?.[field] ?? describedConfig(object, findType)[field]?.default;
      return typeof age === "number" ? age : 0;
    };
    return { everyEntry: ageOf("everyEntry"), eachHour: ageOf("eachHour"), eachDay: ageOf("eachDay") };
  }

  /** What is said about the outputs of an object, by itself first. What a type says is about others, and it has no outputs of its own. */
  function outputDefinitionsOf({ id, type, definition }: LiveObject): NonNullable<Definition["outputs"]>[] {
    if (isTypeId(id)) return [];
    return [definition, ...type.map(findType)].map((definition) => definition?.outputs ?? {});
  }

  function definitionsOf(object: LiveObject, output: string): OutputDefinition[] {
    return outputDefinitionsOf(object).map((outputs) => outputs[output]).filter((described) => described !== undefined);
  }

  /** Debug ports never are. */
  function isRecorded(object: LiveObject, output: string): boolean {
    if (output.startsWith("_")) return false;
    const ofTypes = object.type.map((type) => ({ type, choices: objects.get(`type/${type}`)?.recording }));
    const suggested = definitionsOf(object, output).find(({ recording }) => recording !== undefined)?.recording;
    return recordingDecision(output, { ofObject: object.recording, ofTypes, suggested }).isRecorded;
  }

  /** It follows from the value group. An event has the policy of the data that it carries, and one without data is like something that is only true. */
  function policyOf(object: LiveObject, output: string, valueGroup: ValueGroup): PolicyName {
    if (valueGroup !== "event") return policyByValueGroup[valueGroup];
    const [described] = definitionsOf(object, output);
    return described?.valueType === undefined ? "choices" : policyByValueGroup[valueGroupOfType(described.valueType)];
  }

  /** What the values of an output are like. One that nobody has described is judged by the value it has. */
  function valueGroupOf(object: LiveObject, output: string): ValueGroup {
    const [described] = definitionsOf(object, output);
    if (described?.portType === "event") return "event";
    if (described === undefined) {
      const { value } = object.outputs[output] ?? {};
      return typeof value === "number" || typeof value === "boolean" ? typeof value as "number" | "boolean" : typeof value === "string" ? "text" : "other";
    }
    return valueGroupOfType(described.valueType);
  }

  function valueGroupOfType(valueType: unknown): Exclude<ValueGroup, "event"> {
    return valueGroupByType[basicTypeOf(valueType) ?? ""] ?? "other";
  }

  /** The name of the standard value type that a value type is made of. */
  function basicTypeOf(valueType: unknown, depth = 0): string | undefined {
    const name = isRecord(valueType) ? valueType.type : valueType;
    if (typeof name !== "string") return undefined;
    const base = objects.get(`value-type/${name}`)?.definition?.valueType;
    // Two that are made of each other would never end.
    return base === undefined || depth > 10 ? name : basicTypeOf(base, depth + 1);
  }

  function recordedOutputsOf(object: LiveObject): Map<string, Recorded> {
    const described = outputDefinitionsOf(object).flatMap((outputs) => Object.keys(outputs));
    const found = new Map<string, Recorded>();
    for (const output of new Set([...described, ...Object.keys(object.outputs)])) {
      if (!isRecorded(object, output)) continue;
      const valueGroup = valueGroupOf(object, output);
      const policy = policyOf(object, output, valueGroup);
      const ages = agesOf(policy);
      if (ages === undefined) continue;
      const form = formByValueGroup[valueGroup];
      found.set(output, { policy, form, ages, isAskedFor: form === "event" || object.outputs[output]?.onDemand === true });
    }
    return found;
  }

  /** Looks up how everything on the object is recorded now, and begins and ends accordingly. Returns whether something else has to be asked for. */
  function review(id: string): boolean {
    const object = objects.get(id);
    const before = recorded.get(id);
    const after = object ? recordedOutputsOf(object) : new Map<string, Recorded>();
    if (after.size > 0) recorded.set(id, after);
    else recorded.delete(id);
    for (const output of before?.keys() ?? []) if (!after.has(output)) lose(id, output);
    for (const [output, { form, ages }] of after) {
      const known = before?.get(output);
      if (known?.form !== form || !Bun.deepEquals(known.ages, ages)) keeper.save({ op: "record", address: addressOfOutput(id, output), form, ages });
      if (object!.online) saveNow(id, output, form);
      else lose(id, output);
    }
    return !Bun.deepEquals(namesAskedFor(before), namesAskedFor(after));
  }

  /** Says how the output is now. It makes no difference to say it again. */
  function saveNow(id: string, output: string, form: HistoryForm) {
    const now = Date.now();
    const address = addressOfOutput(id, output);
    if (form === "event") return keeper.save({ op: "known", address, ts: now });
    const current = objects.get(id)!.outputs[output];
    // The value of an on-demand state comes when the owner has been asked for it.
    if (current?.onDemand !== true) keeper.save({ op: "state", address, ts: current?.ts ?? now, value: current?.value, now });
  }

  function lose(id: string, output: string) {
    keeper.save({ op: "unknown", address: addressOfOutput(id, output), ts: Date.now() });
  }

  const partsThatDecide = ["type", "definition", "recording", "online"];

  return {
    changed(id, before, data) {
      const outputs = isRecord(data?.outputs) ? Object.entries(data.outputs) : [];
      // An output that is new can be one that nobody has described, and `all` is for those too.
      const isDecidedAgain = ([name, output]: [string, unknown]) => !Object.hasOwn(before?.outputs ?? {}, name) || !isRecord(output) || output.onDemand !== undefined;
      if (data === null || partsThatDecide.some((part) => Object.hasOwn(data, part)) || outputs.some(isDecidedAgain)) review(id);
      else {
        const known = recorded.get(id);
        for (const [output] of outputs) if (known?.has(output)) saveNow(id, output, known.get(output)!.form);
      }

      if (id.startsWith("policy/")) return [...objects.keys()].filter((other) => other !== id && review(other));
      if (!id.startsWith("type/") && !id.startsWith("value-type/")) return [];
      const name = id.slice("type/".length);
      const users = id.startsWith("type/") ? [...objects.values()].filter(({ type }) => type.includes(name)).map((object) => object.id) : [...recorded.keys()];
      return users.filter((user) => user !== id && review(user));
    },

    happened(id, output, ts, data) {
      const known = recorded.get(id)?.get(output);
      if (!known) return;
      const address = addressOfOutput(id, output);
      if (known.form === "event") keeper.save({ op: "event", address, ts, data });
      else keeper.save({ op: "state", address, ts, value: data, now: Date.now() });
    },

    askedFor: (id) => namesAskedFor(recorded.get(id)),

    policies: () => new Map([...recorded].flatMap(([id, outputs]) => [...outputs].map(([output, { policy }]): [string, string] => [addressOfOutput(id, output), policy]))),

    valueGroupOf(address) {
      const { id, path } = parseAddress(address);
      const output = outputIn(path);
      const object = objects.get(id);
      if (!object || output === undefined || (!Object.hasOwn(object.outputs, output) && definitionsOf(object, output).length === 0)) return undefined;
      return valueGroupOf(object, output);
    },

    checkChoices(id, choices) {
      if (!isRecord(choices)) throw new F1Error("invalid", `"recording" of "${id}" must be an object with true or false for "all" or for an output, such as "outputs.on"`);
      for (const [port, chosen] of Object.entries(choices)) {
        if (port !== "all" && !/^outputs\.[^._][^.]*$/.test(port)) throw new F1Error("invalid", `"${port}" of "${id}" cannot be recorded. Only outputs can, such as "outputs.on", or "all" of them`);
        if (chosen !== null && typeof chosen !== "boolean") throw new F1Error("invalid", `Whether "${port}" of "${id}" is recorded must be true or false. Which policy applies follows from the value type`);
      }
    },

    async read(address, request) {
      const { id, path } = parseAddress(address);
      const output = outputIn(path);
      if (output === undefined || path.length !== 2) throw new F1Error("invalid", `"${address}" has no history. Only an output has, such as "hue/lamp-3:outputs.on"`);
      const recording = recorded.get(id)?.get(output)?.policy ?? notRecorded;
      return { ...(await keeper.read(address, request)), recording };
    },
  };
}

function namesAskedFor(outputs: ReadonlyMap<string, Recorded> | undefined): string[] {
  return [...(outputs ?? [])].filter(([, { isAskedFor }]) => isAskedFor).map(([output]) => output).sort();
}
