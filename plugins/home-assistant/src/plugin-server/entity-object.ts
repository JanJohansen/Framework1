import { switchable, type Changes, type Client, type ObjectDefinition, type OwnedObject, type TypeReference } from "@f1/sdk";
import { entity } from "../types/entity.ts";
import { visibleAttributes } from "./attributes.ts";
import type { EntityState } from "./entity-states.ts";
import { inputsOfLight, namesOfInputs, typesOfLight, valuesOfLight, type CallService } from "./light.ts";
import { replacingPatch, type PlainRecord } from "./patches.ts";
import { domainOf, type Tags } from "./registry.ts";
import { isSwitchable, onOff, readerFor, readState } from "./state-values.ts";

/** Everything that decides what the object looks like. */
export interface KnownAboutEntity {
  state: EntityState;
  /** The tags that come from the lists in Home Assistant, and not from the state. */
  registryTags: Tags;
  /** Why the state may be outdated. It is shown instead of what the state itself says is wrong. */
  trouble?: string;
}

/**
 * The live object of one entity. `announceEntity` makes it, and `update` is given what has changed of what
 * is known. It sends only what is different from what it sent before. A lamp also has inputs, which lead to
 * `callService`.
 */
export interface EntityObject {
  update(changes: Partial<KnownAboutEntity>): void;
  remove(): void;
}

/** What the state of an entity says about its object. */
interface Description {
  type: readonly TypeReference[];
  /** Only when the types do not describe the state. */
  definition?: ObjectDefinition;
  /** Those that are missing are not known. */
  values: Record<string, unknown>;
  problem?: string;
}

/** What has been sent about the object. */
interface Shown extends Pick<Description, "type" | "definition"> {
  name: string | undefined;
  tags: Tags;
  /** Those of a lamp. `null` for each as long as it cannot be switched. */
  inputs: Record<string, {} | null>;
  /** The timestamp of a value that is gone says when it went away, so that the next is not taken for an older one. */
  outputs: Record<string, { value?: unknown; ts: number }>;
  attributes: PlainRecord;
  /**
   * Without a timestamp, so that the order of arrival decides. F1 can have a newer error from before the
   * plugin was restarted, and the state that solves it can be older than that.
   */
  error: string[];
}

export const noContact = "Home Assistant has no contact with it";

export function announceEntity(f1: Client, entityId: string, first: KnownAboutEntity, callService: CallService): EntityObject {
  let known = first;
  let shown = show(entityId, known);
  let object = announce(shown, {}, known.state);

  function announce(next: Shown, previousAttributes: PlainRecord, { updatedAt }: EntityState): OwnedObject {
    const { type, definition, name, tags, inputs, outputs, attributes, error } = next;
    const announced: OwnedObject = f1.announce(entityId, {
      type: type as string[],
      name,
      tags,
      ...(definition && { definition }),
      // Only lamps can be switched, although other entities have the type switchable@1 too.
      ...(isLight(entityId) && { onInput: inputsOfLight(entityId, type, callService), inputs }),
      outputs: { ...outputs, attributes: { onDemand: true }, error: { value: error } },
    });
    // Those who already subscribe to the attributes keep what they have, and only a patch can remove a part of it.
    announced.patch({ outputs: { attributes: { value: replacingPatch(previousAttributes, attributes), ts: updatedAt } } });
    return announced;
  }

  return {
    update(changes) {
      const previous = shown;
      known = { ...known, ...changes };
      shown = show(entityId, known, previous);
      const isDescribedAnew = !Bun.deepEquals([shown.type, shown.definition], [previous.type, previous.definition]);
      if (isDescribedAnew) object = announce(shown, previous.attributes, known.state);
      else {
        const different = differences(previous, shown, known.state);
        if (Object.keys(different).length > 0) object.patch(different);
      }
    },
    remove: () => object.remove(),
  };
}

function isLight(entityId: string): boolean {
  return domainOf(entityId) === "light";
}

function describe(entityId: string, state: EntityState): Description {
  const domain = domainOf(entityId);
  if (!isSwitchable(domain)) {
    const reader = readerFor(domain, state);
    const { value, problem } = readState(reader, state);
    return {
      type: [entity],
      definition: { outputs: { state: { portType: "state", valueType: reader.valueType } } },
      values: { state: value },
      problem: problem && `state: ${problem}`,
    };
  }
  const { value, problem } = readState(onOff, state);
  return {
    type: isLight(entityId) ? typesOfLight(state) : [switchable, entity],
    values: { ...(isLight(entityId) && valuesOfLight(state)), on: value },
    problem: problem && `on: ${problem}`,
  };
}

function show(entityId: string, { state, registryTags, trouble }: KnownAboutEntity, previous?: Shown): Shown {
  const { friendly_name: name, device_class: currentClass } = state.attributes;
  const isUnavailable = state.state === "unavailable";
  // Home Assistant can leave out what it cannot reach, so what was there before is the best answer.
  const kept = isUnavailable ? previous : undefined;
  const deviceClass = typeof currentClass === "string" ? [currentClass] : kept?.tags["device-class"];
  const described = kept ? undefined : describe(entityId, state);
  const problem = trouble ?? (isUnavailable ? noContact : described?.problem);
  const type = kept?.type ?? described!.type;
  // Home Assistant would answer that all is well, and do nothing.
  const canBeSwitched = trouble === undefined && !isUnavailable;
  const inputs = isLight(entityId) ? namesOfInputs(type) : [];
  return {
    type,
    definition: kept ? kept.definition : described!.definition,
    name: typeof name === "string" ? name : undefined,
    tags: deviceClass ? { ...registryTags, "device-class": deviceClass } : registryTags,
    inputs: Object.fromEntries(inputs.map((input) => [input, canBeSwitched ? {} : null])),
    outputs: kept?.outputs ?? latestOutputs(described!.values, state, previous?.outputs),
    attributes: visibleAttributes(state.attributes),
    error: problem === undefined ? [] : [problem],
  };
}

function latestOutputs(values: Description["values"], state: EntityState, previous: Shown["outputs"] = {}): Shown["outputs"] {
  const outputs = { ...previous };
  for (const name of new Set([...Object.keys(previous), ...Object.keys(values)])) {
    const value = values[name];
    if (!Bun.deepEquals(value, previous[name]?.value)) outputs[name] = { value, ts: timestampOf(name, state) };
  }
  return outputs;
}

function differences(previous: Shown, next: Shown, { updatedAt }: EntityState): Changes {
  const outputs: Changes["outputs"] = {};
  for (const [name, output] of Object.entries(next.outputs)) {
    if (output !== previous.outputs[name]) outputs[name] = { value: output.value ?? null, ts: output.ts };
  }
  if (!Bun.deepEquals(next.attributes, previous.attributes)) {
    outputs.attributes = { value: replacingPatch(previous.attributes, next.attributes), ts: updatedAt };
  }
  if (!Bun.deepEquals(next.error, previous.error)) outputs.error = { value: next.error };

  const changes: Changes = {};
  if (Object.keys(outputs).length > 0) changes.outputs = outputs;
  if (!Bun.deepEquals(next.inputs, previous.inputs)) changes.inputs = next.inputs;
  if (next.name !== previous.name) changes.name = next.name ?? null;
  if (!Bun.deepEquals(next.tags, previous.tags)) changes.tags = replacingPatch(previous.tags, next.tags) as Changes["tags"];
  return changes;
}

/** When Home Assistant saw the value. Everything except the state itself comes from the attributes. */
function timestampOf(output: string, { changedAt, updatedAt }: EntityState): number {
  return output === "on" || output === "state" ? changedAt : updatedAt;
}
