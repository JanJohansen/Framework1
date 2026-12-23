import { switchable, type Changes, type Client, type ObjectDefinition, type OwnedObject, type TypeReference } from "@f1/sdk";
import { entity } from "../types/entity.ts";
import { replacingPatch, visibleAttributes, type Attributes } from "./attributes.ts";
import type { EntityState } from "./entity-states.ts";
import { typesOfLight, valuesOfLight } from "./light.ts";
import { domainOf } from "./registry.ts";
import { isSwitchable, onOff, readerFor, readState } from "./state-values.ts";

/**
 * The live object of one entity. `announceEntity` makes it, and `update` is given each new state from Home
 * Assistant. It sends only what is different from what it sent before.
 */
export interface EntityObject {
  update(state: EntityState): void;
  remove(): void;
}

type Tags = Record<string, string[]>;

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
  /** The timestamp of a value that is gone says when it went away, so that the next is not taken for an older one. */
  outputs: Record<string, { value?: unknown; ts: number }>;
  attributes: Attributes;
  error: string[];
}

export function announceEntity(f1: Client, entityId: string, registryTags: Tags, state: EntityState): EntityObject {
  let shown = show(entityId, registryTags, state);
  let object = announce(shown, {}, state);

  function announce(next: Shown, previousAttributes: Attributes, { updatedAt }: EntityState): OwnedObject {
    const { type, definition, name, tags, outputs, attributes, error } = next;
    const announced: OwnedObject = f1.announce(entityId, {
      type: type as string[],
      name,
      tags,
      ...(definition && { definition }),
      outputs: { ...outputs, attributes: { onDemand: true }, error: { value: error, ts: updatedAt } },
    });
    // Those who already subscribe to the attributes keep what they have, and only a patch can remove a part of it.
    announced.patch({ outputs: { attributes: { value: replacingPatch(previousAttributes, attributes), ts: updatedAt } } });
    return announced;
  }

  return {
    update(state) {
      const previous = shown;
      shown = show(entityId, registryTags, state, previous);
      const isDescribedAnew = !Bun.deepEquals([shown.type, shown.definition], [previous.type, previous.definition]);
      if (isDescribedAnew) object = announce(shown, previous.attributes, state);
      else {
        const changes = differences(previous, shown, state);
        if (Object.keys(changes).length > 0) object.patch(changes);
      }
    },
    remove: () => object.remove(),
  };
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
  const isLight = domain === "light";
  return {
    type: isLight ? typesOfLight(state) : [switchable, entity],
    values: { ...(isLight && valuesOfLight(state)), on: value },
    problem: problem && `on: ${problem}`,
  };
}

function show(entityId: string, registryTags: Tags, state: EntityState, previous?: Shown): Shown {
  const { friendly_name: name, device_class: deviceClass } = state.attributes;
  const shared = {
    name: typeof name === "string" ? name : undefined,
    attributes: visibleAttributes(state.attributes),
  };
  const isUnavailable = state.state === "unavailable";
  // Home Assistant can leave out what it cannot reach, so what was there before is the best answer.
  if (isUnavailable && previous) return { ...previous, ...shared, error: [noContact] };

  const { type, definition, values, problem } = describe(entityId, state);
  const outputs = { ...previous?.outputs };
  for (const [output, value] of Object.entries(values)) {
    if (!Bun.deepEquals(value, outputs[output]?.value)) outputs[output] = { value, ts: timeOf(output, state) };
  }
  for (const [output, { value }] of Object.entries(outputs)) {
    if (value !== undefined && values[output] === undefined) outputs[output] = { ts: timeOf(output, state) };
  }
  return {
    ...shared,
    type,
    definition,
    tags: typeof deviceClass === "string" ? { ...registryTags, "device-class": [deviceClass] } : registryTags,
    outputs,
    error: isUnavailable ? [noContact] : problem ? [problem] : [],
  };
}

const noContact = "Home Assistant has no contact with it";

function differences(previous: Shown, next: Shown, { updatedAt }: EntityState): Changes {
  const outputs: Changes["outputs"] = {};
  for (const [name, output] of Object.entries(next.outputs)) {
    if (output !== previous.outputs[name]) outputs[name] = { value: output.value ?? null, ts: output.ts };
  }
  if (!Bun.deepEquals(next.attributes, previous.attributes)) {
    outputs.attributes = { value: replacingPatch(previous.attributes, next.attributes), ts: updatedAt };
  }
  if (!Bun.deepEquals(next.error, previous.error)) outputs.error = { value: next.error, ts: updatedAt };

  const changes: Changes = {};
  if (Object.keys(outputs).length > 0) changes.outputs = outputs;
  if (next.name !== previous.name) changes.name = next.name ?? null;
  if (!Bun.deepEquals(next.tags, previous.tags)) changes.tags = replacingPatch(previous.tags, next.tags) as Changes["tags"];
  return changes;
}

/** When Home Assistant saw the value. Everything except the state itself comes from the attributes. */
function timeOf(output: string, { changedAt, updatedAt }: EntityState): number {
  return output === "on" || output === "state" ? changedAt : updatedAt;
}
