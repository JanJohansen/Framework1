import type { Changes, Client, OwnedObject, State } from "@f1/sdk";
import type { EntityState } from "./entity-states.ts";
import { typesOfLight, valuesOfLight, type LightTypes, type LightValues } from "./light.ts";

/**
 * The live object of one lamp. `announceLamp` makes it, and `update` is given each new state from Home
 * Assistant. It sends only what is different from what it sent before.
 */
export interface Lamp {
  update(state: EntityState): void;
  remove(): void;
}

/** What has been sent about the lamp. */
interface Shown {
  type: LightTypes;
  name: string | undefined;
  values: LightValues;
  error: string[];
}

type OutputName = keyof LightValues;
const outputNames: readonly OutputName[] = ["on", "brightness", "colorTemperature", "color"];

export function announceLamp(f1: Client, entityId: string, tags: Record<string, string[]>, state: EntityState): Lamp {
  let shown = show(state);
  const { type, name, values, error } = shown;
  const outputs = Object.fromEntries(
    outputNames.filter((output) => values[output] !== undefined).map((output) => [output, { value: values[output], ts: timeOf(output, state) }]),
  );
  const lamp: OwnedObject<LightTypes, {}> = f1.announce(entityId, {
    type,
    name,
    tags,
    outputs: { ...outputs, error: { value: error, ts: state.updatedAt } },
  });

  return {
    update(next) {
      const previous = shown;
      shown = show(next, previous);
      const changes = differences(previous, shown, next);
      if (Object.keys(changes).length > 0) lamp.patch(changes);
    },
    remove: () => lamp.remove(),
  };
}

function show(state: EntityState, previous?: Shown): Shown {
  const { friendly_name: name } = state.attributes;
  const isUnavailable = state.state === "unavailable";
  return {
    // Home Assistant leaves out what it cannot reach, so what was there before is the best answer.
    type: isUnavailable && previous ? previous.type : typesOfLight(state),
    values: isUnavailable && previous ? previous.values : valuesOfLight(state),
    name: typeof name === "string" ? name : undefined,
    error: isUnavailable ? ["Home Assistant has no contact with it"] : [],
  };
}

function differences(previous: Shown, next: Shown, state: EntityState): Changes<LightTypes, {}> {
  const outputs: Record<string, State<unknown> | { value: null; ts: number }> = {};
  for (const output of outputNames) {
    const value = next.values[output];
    if (Bun.deepEquals(value, previous.values[output])) continue;
    // The time also says when a value went away, so that the next value is not taken for an older one.
    outputs[output] = { value: value ?? null, ts: timeOf(output, state) };
  }
  if (!Bun.deepEquals(next.error, previous.error)) outputs.error = { value: next.error, ts: state.updatedAt };

  const changes: Changes<LightTypes, {}> = {};
  if (Object.keys(outputs).length > 0) changes.outputs = outputs;
  if (next.name !== previous.name) changes.name = next.name ?? null;
  if (!Bun.deepEquals(next.type, previous.type)) changes.type = next.type;
  return changes;
}

/** When Home Assistant saw the value. Everything except whether the lamp is on comes from its attributes. */
function timeOf(output: OutputName, { changedAt, updatedAt }: EntityState): number {
  return output === "on" ? changedAt : updatedAt;
}
