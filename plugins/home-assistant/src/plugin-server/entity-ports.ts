import { colorLight, colorTemperatureLight, dimmableLight, type ValueTypeReference } from "@f1/sdk";
import { visibleAttributes } from "./attributes.ts";
import type { EntityState } from "./entity-states.ts";
import { inputsOfLight, kindsOfLight, valuesOfLight, type CallService } from "./light.ts";
import { domainOf } from "./registry.ts";
import { isSwitchable, onOff, readerFor, readState } from "./state-values.ts";

/** What Home Assistant says about the object's ports when it has no contact with the entity. */
export const noContact = "Home Assistant has no contact with it";

/** Everything that decides what the ports of an entity look like. */
export interface KnownAboutEntity {
  state: EntityState;
  /** Why the state may be outdated. It is shown as the error of the entity's ports, instead of what the state says. */
  trouble?: string;
}

/** A port as the device describes it: a state, with its value type and a description for the user. */
export interface PortDefinition {
  portType: "state";
  valueType: ValueTypeReference;
  description: string;
}

/**
 * What one entity has as ports on its device, in the form that the device needs. Nothing is announced here.
 * The device puts the ports of all its entities together, and sends only what is different.
 */
export interface PortsOfEntity {
  /** The inputs and outputs, with their value types and descriptions, for the definition of the device. */
  definition: { inputs: Record<string, PortDefinition>; outputs: Record<string, PortDefinition> };
  /** `{}` for an input that can be used, and `null` for one that cannot be used now. */
  inputs: Record<string, {} | null>;
  /** What happens when somebody asks for a value of an input. */
  onInput: Record<string, (value: never) => unknown>;
  /** The value of each output and when Home Assistant saw it. No value means that it is not known. */
  outputs: Record<string, { value?: unknown; ts: number }>;
  /** What is wrong, each text beginning with the name of the port that it is about. */
  error: string[];
  /** Whether Home Assistant can reach the entity now. A device is available when one of its entities is. */
  reachable: boolean;
}

/**
 * The ports of one entity, which change as Home Assistant reports it. `update` is given what has changed of
 * what is known, and `ports` is what the entity has now.
 */
export interface EntityPorts {
  readonly ports: PortsOfEntity;
  update(changes: Partial<KnownAboutEntity>): void;
}

export function createEntityPorts(entityId: string, first: KnownAboutEntity, callService: CallService): EntityPorts {
  let known = first;
  let ports = show(entityId, known, callService);
  return {
    get ports() {
      return ports;
    },
    update(changes) {
      known = { ...known, ...changes };
      ports = show(entityId, known, callService, ports);
    },
  };
}

/**
 * The name of a port. It is the entity ID with the dot changed to a dash, which is the whole name for a state
 * of an entity, and otherwise has the part of the value after it, such as `light-reading_lamp-brightness`.
 */
export function portName(entityId: string, part?: string): string {
  const base = entityId.replace(".", "-");
  return part === undefined ? base : `${base}-${part}`;
}

/** The part of the ports that comes from the state and attributes, before anything is kept from earlier. */
interface Description {
  definition: PortsOfEntity["definition"];
  values: Record<string, unknown>;
  onInput: PortsOfEntity["onInput"];
  problem?: string;
}

/**
 * `previous` is what was there before. When the entity is unavailable, Home Assistant may have left out what
 * it cannot reach, so the ports that were there stay, and only the attributes and the error change.
 */
function show(entityId: string, known: KnownAboutEntity, callService: CallService, previous?: PortsOfEntity): PortsOfEntity {
  const { state, trouble } = known;
  const isUnavailable = state.state === "unavailable";
  const kept = isUnavailable ? previous : undefined;
  const described = kept ? undefined : describe(entityId, known, callService);
  const definition = kept ? kept.definition : described!.definition;
  const onInput = kept ? kept.onInput : described!.onInput;
  // Home Assistant would answer that all is well to a request for a lamp it cannot reach, and do nothing.
  const canBeSwitched = trouble === undefined && !isUnavailable;
  const inputs = Object.fromEntries(Object.keys(onInput).map((name) => [name, canBeSwitched ? {} : null]));
  const problem = trouble ?? (isUnavailable ? noContact : described?.problem);
  const primary = isSwitchable(domainOf(entityId)) ? portName(entityId, "on") : portName(entityId);

  const stateOutputs = kept ? kept.outputs : latestOutputs(entityId, described!.values, state, previous?.outputs);
  const attributesName = portName(entityId, "attributes");
  const attributes = sameOr(previous?.outputs[attributesName], { value: visibleAttributes(state.attributes), ts: state.updatedAt });
  return {
    definition,
    inputs,
    onInput,
    outputs: { ...stateOutputs, [attributesName]: attributes },
    error: problem === undefined ? [] : [`${primary}: ${problem}`],
    reachable: !isUnavailable && trouble === undefined,
  };
}

/** What the state and attributes say about the ports: their value types, values and what can be asked of them. */
function describe(entityId: string, known: KnownAboutEntity, callService: CallService): Description {
  const { state } = known;
  const domain = domainOf(entityId);
  const outputs: Record<string, PortDefinition> = {};
  const inputs: Record<string, PortDefinition> = {};
  const values: Record<string, unknown> = {};
  let onInput: PortsOfEntity["onInput"] = {};
  let problem: string | undefined;

  if (!isSwitchable(domain)) {
    const reader = readerFor(domain, state);
    const read = readState(reader, state);
    const name = portName(entityId);
    outputs[name] = statePort(reader.valueType, descriptionOfReading(state));
    values[name] = read.value;
    problem = read.problem;
  } else {
    const read = readState(onOff, state);
    const onName = portName(entityId, "on");
    outputs[onName] = statePort("boolean@1", `Whether ${nounOfDomain(domain)} is on`);
    values[onName] = read.value;
    problem = read.problem;
    if (domain === "light") {
      const kinds = kindsOfLight(state);
      const lightValues = valuesOfLight(state);
      inputs[portName(entityId, "on")] = statePort("boolean@1", "Turns the light on or off");
      if (kinds.dimmable) inputs[portName(entityId, "brightness")] = statePort(dimmableLight.outputs.brightness.valueType, "Sets the desired brightness of the light");
      const extras = [
        kinds.dimmable && { part: "brightness", valueType: dimmableLight.outputs.brightness.valueType, description: "Actual brightness of the light", value: lightValues.brightness },
        kinds.colorTemperature && {
          part: "colorTemperature",
          valueType: colorTemperatureLight.outputs.colorTemperature.valueType,
          description: "Actual colour temperature of the light",
          value: lightValues.colorTemperature,
        },
        kinds.colour && { part: "color", valueType: colorLight.outputs.color.valueType, description: "Actual colour of the light", value: lightValues.color },
      ];
      for (const extra of extras) {
        if (!extra) continue;
        const name = portName(entityId, extra.part);
        outputs[name] = statePort(extra.valueType, extra.description);
        values[name] = extra.value;
      }
      onInput = Object.fromEntries(
        Object.entries(inputsOfLight(entityId, kinds.dimmable, callService)).map(([part, call]) => [portName(entityId, part), call]),
      );
    }
  }
  outputs[portName(entityId, "attributes")] = statePort("json@1", "Everything Home Assistant says about it, except secrets");
  return { definition: { inputs, outputs }, values, onInput, problem };
}

function statePort(valueType: ValueTypeReference, description: string): PortDefinition {
  return { portType: "state", valueType, description };
}

/** What a sensor measures, by its device class. A reading of another kind says what Home Assistant reports. */
const measurementsByDeviceClass: Record<string, string> = {
  battery: "Battery level",
  current: "Current measured",
  energy: "Energy the device has used",
  humidity: "Humidity measured by the sensor",
  illuminance: "Light level measured by the sensor",
  power: "Power the device uses now",
  temperature: "Temperature measured by the sensor",
  voltage: "Voltage measured",
};

/** The description of a reading, such as "Temperature measured by the sensor". It is what the port is, not what Home Assistant calls the entity. */
function descriptionOfReading({ attributes }: EntityState): string {
  const deviceClass = attributes.device_class;
  return (typeof deviceClass === "string" && measurementsByDeviceClass[deviceClass]) || "The state that Home Assistant reports";
}

/** What a switchable entity is called in a description, such as "the light" in "Whether the light is on". */
function nounOfDomain(domain: string): string {
  const nouns: Record<string, string> = { light: "the light", switch: "the switch" };
  return nouns[domain] ?? "the device";
}

/** Keeps the time of a value that has not changed, so that a later value is not taken for an older one. */
function latestOutputs(
  entityId: string,
  values: Record<string, unknown>,
  state: EntityState,
  previous: PortsOfEntity["outputs"] = {},
): PortsOfEntity["outputs"] {
  const outputs: PortsOfEntity["outputs"] = {};
  for (const [name, value] of Object.entries(values)) {
    outputs[name] = sameOr(previous[name], { value, ts: timestampOf(entityId, name, state) });
  }
  return outputs;
}

function sameOr<Output extends { value?: unknown; ts: number }>(previous: Output | undefined, next: Output): Output {
  return previous !== undefined && Bun.deepEquals(previous.value, next.value) ? previous : next;
}

/** When Home Assistant saw the value. The state and the on-off value come from the time of the change, everything else from the update. */
function timestampOf(entityId: string, name: string, { changedAt, updatedAt }: EntityState): number {
  return name === portName(entityId) || name === portName(entityId, "on") ? changedAt : updatedAt;
}
