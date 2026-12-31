import type { OutgoingStream, TypeDefinition, ValueTypeReference } from "@f1/sdk";
import { typesOfEntity } from "./device-types.ts";
import { partsOfEntity, type CallService, type LampControl, type LastEvent, type SendVideo } from "./entity-parts.ts";
import type { EntityState } from "./entity-states.ts";
import { createLampCommands } from "./lamp-commands.ts";

/** What Home Assistant says about the object's ports when it has no contact with the entity. */
export const noContact = "Home Assistant has no contact with it";

/** Everything that decides what the ports of an entity look like. */
export interface KnownAboutEntity {
  state: EntityState;
  /** Why the state may be outdated. It is shown as the error of the entity's ports, instead of what the state says. */
  trouble?: string;
}

/** A port as the device describes it: a state, an event or a stream, with its value type, and a name and a description for the user. */
export interface PortDefinition {
  portType: "state" | "event" | "stream";
  valueType: ValueTypeReference;
  /** What it is called by itself, such as "Brightness". The device puts the name of the entity to it. */
  name: string;
  description: string;
  /** `connection` for the strength of its signal. The device adds `setting`, from what Home Assistant says of the entity. */
  group?: "setting" | "connection";
  /** Whether it is suggested to record it. The device adds it to its outputs. */
  recording?: true;
}

/** Something that the device can be asked to do. None of them has arguments. */
export interface CallDefinition {
  name: string;
  description: string;
}

/**
 * What one entity has as ports on its device, in the form that the device needs. Nothing is announced here.
 * The device puts the ports of all its entities together, and sends only what is different.
 */
export interface PortsOfEntity {
  /** The port that the entity is mostly about, such as the one that says whether a lamp is on. It gets the name of the entity. */
  mainPort: string;
  /** What the entity says that its device is, and can do. Those that promise ports count only for the entity that the device is for. */
  types: TypeDefinition[];
  /** What a port is called when its entity is the one that the device is for, such as `on` for `light-reading_lamp-on`. */
  sharedNames: Record<string, string>;
  /** The inputs, outputs and calls, with their names and descriptions, for the definition of the device. */
  definition: { inputs: Record<string, PortDefinition>; outputs: Record<string, PortDefinition>; calls: Record<string, CallDefinition> };
  /** `{}` for an input that can be used, and `null` for one that cannot be used now. */
  inputs: Record<string, {} | null>;
  /** The same for each call. */
  calls: Record<string, {} | null>;
  /** What happens when somebody asks for a value of an input. */
  onInput: Record<string, (value: never) => unknown>;
  /** What happens when somebody runs a call. */
  onCall: Record<string, () => unknown>;
  /** What happens when somebody receives a stream. */
  onStreamOutput: Record<string, (stream: OutgoingStream) => unknown>;
  /** The value of each output and when Home Assistant saw it. No value means that it is not known. */
  outputs: Record<string, { value?: unknown; ts: number }>;
  /** The latest of each event. An event that has a later time than the one before it has just happened, or happened while there was no contact. */
  events: Record<string, LastEvent>;
  /** Whether it is about a battery: its level, or whether it is low. */
  isBattery: boolean;
  /** What is wrong with the entity, if anything. */
  problem?: string;
  /** Whether Home Assistant can reach the entity now. A device is available when one of its entities is. */
  reachable: boolean;
}

/**
 * The ports of one entity, which change as Home Assistant reports it. `update` is given what has changed of
 * what is known, and `ports` is what the entity has now.
 */
export interface EntityPorts {
  /** The latest that Home Assistant has said. */
  readonly state: EntityState;
  readonly ports: PortsOfEntity;
  update(changes: Partial<KnownAboutEntity>): void;
  /** Gives an output the value that it had last, unless a later one is known. */
  remember(port: string, last: { value: unknown; ts: number }): void;
}

/**
 * What is needed for the video of a camera. `isShown` is asked each time the ports are described, since an administrator can change it.
 */
export interface CameraVideo {
  isShown(): boolean;
  send: SendVideo;
}

/** `onChange` is called when the ports have changed without `update` or `remember`, which is when somebody has set a transition time. */
export function createEntityPorts(entityId: string, first: KnownAboutEntity, callService: CallService, onChange?: () => void, video?: CameraVideo): EntityPorts {
  const transition = portName(entityId, "transition");
  const lamp: LampControl = {
    ...createLampCommands((service, data) => callService(service, entityId, data), () => ports.outputs[transition]?.value as number | undefined),
    setTransition(value) {
      // Later than the one before, also when both are set in the same millisecond.
      const ts = Math.max(Date.now(), (ports.outputs[transition]?.ts ?? 0) + 1);
      ports = { ...ports, outputs: { ...ports.outputs, [transition]: { value, ts } } };
      onChange?.();
    },
  };
  let known = first;
  const sendVideo = () => (video?.isShown() ? video.send : undefined);
  let ports = show(entityId, known, callService, lamp, sendVideo());
  return {
    get state() {
      return known.state;
    },
    get ports() {
      return ports;
    },
    update(changes) {
      known = { ...known, ...changes };
      ports = show(entityId, known, callService, lamp, sendVideo(), ports);
    },
    remember(port, last) {
      const now = ports.outputs[port];
      if (now && (now.value === undefined || now.ts < last.ts)) ports = { ...ports, outputs: { ...ports.outputs, [port]: last } };
    },
  };
}

/**
 * The ID of a port. It is the entity ID with the dot changed to a dash, which is the whole name for a state
 * of an entity, and otherwise has the part of the value after it, such as `light-reading_lamp-brightness`. The entity that a device
 * is for has only the part, see `withSharedNames`.
 */
export function portName(entityId: string, part?: string): string {
  const base = entityId.replace(".", "-");
  return part === undefined ? base : `${base}-${part}`;
}

/** The name that an output of the device has on the entity itself, such as `light-reading_lamp-on` for `on`. `undefined` for one that is made from another. */
export function ownPortOf({ outputs, sharedNames }: PortsOfEntity, output: string): string | undefined {
  return Object.keys(outputs).find((port) => port === output || sharedNames[port] === output);
}

/** The part of the ports that comes from the state, before anything is kept from earlier. */
interface Description extends Pick<PortsOfEntity, "mainPort" | "types" | "sharedNames" | "definition" | "isBattery" | "onInput" | "onCall" | "onStreamOutput"> {
  values: Record<string, unknown>;
  events: PortsOfEntity["events"];
  problem?: string;
}

/**
 * `previous` is what was there before. When the entity is unavailable, Home Assistant may have left out what
 * it cannot reach, so the ports that were there stay, and only the error changes.
 */
function show(entityId: string, { state, trouble }: KnownAboutEntity, callService: CallService, lamp: LampControl, sendVideo: SendVideo | undefined, previous?: PortsOfEntity): PortsOfEntity {
  const isUnavailable = state.state === "unavailable";
  const described = isUnavailable && previous ? undefined : describe(entityId, state, callService, lamp, sendVideo);
  const { mainPort, types, sharedNames, definition, isBattery, onInput, onCall, onStreamOutput } = described ?? previous!;
  const problem = trouble ?? (isUnavailable ? noContact : described?.problem);
  // Home Assistant would answer that all is well to a request for a lamp it cannot reach, and do nothing.
  const canBeUsed = trouble === undefined && !isUnavailable;
  const usable = (listeners: object) => Object.fromEntries(Object.keys(listeners).map((name) => [name, canBeUsed ? {} : null]));
  const hasPorts = Object.values(definition).some((ports) => Object.keys(ports).length > 0);
  return {
    mainPort,
    types,
    sharedNames,
    definition,
    isBattery,
    inputs: usable(onInput),
    calls: usable(onCall),
    onInput,
    onCall,
    onStreamOutput,
    // Without contact, the latest that is known is kept, so that it is not taken for a new one when the contact returns.
    events: described ? { ...previous?.events, ...described.events } : previous!.events,
    outputs: described ? latestOutputs(described, state, previous) : previous!.outputs,
    ...(problem !== undefined && hasPorts && { problem }),
    reachable: canBeUsed,
  };
}

/** Whether the entity says how strong the signal of the device is. The quality of a Zigbee link has a unit of its own, and no class. */
const isSignalStrength = ({ attributes }: EntityState) => attributes.device_class === "signal_strength" || attributes.unit_of_measurement === "lqi";

/** What the state and attributes say about the ports: their value types, values and what can be asked of them. */
function describe(entityId: string, state: EntityState, callService: CallService, lamp: LampControl, sendVideo: SendVideo | undefined): Description {
  const { parts, problem } = partsOfEntity(entityId, state, callService, lamp, sendVideo);
  const described: Description = {
    mainPort: portName(entityId, parts[0]?.part),
    types: typesOfEntity(entityId, state, parts),
    sharedNames: Object.fromEntries(parts.flatMap(({ part }) => (part === undefined ? [] : [[portName(entityId, part), part]]))),
    definition: { inputs: {}, outputs: {}, calls: {} },
    isBattery: state.attributes.device_class === "battery",
    onInput: {},
    onCall: {},
    onStreamOutput: {},
    values: {},
    events: {},
    problem,
  };
  for (const { part, name, input, output, call, event, stream } of parts) {
    const port = portName(entityId, part);
    if (input) {
      described.definition.inputs[port] = { portType: "state", valueType: input.valueType, name, description: input.description };
      described.onInput[port] = input.set;
    }
    if (output) {
      described.definition.outputs[port] = { portType: "state", valueType: output.valueType, name, description: output.description, ...(isSignalStrength(state) && { group: "connection" }) };
      described.values[port] = output.value;
    }
    if (event) {
      described.definition.outputs[port] = { portType: "event", valueType: event.valueType, name, description: event.description };
      if (event.last) described.events[port] = event.last;
    }
    if (stream) {
      described.definition.outputs[port] = { portType: "stream", valueType: stream.valueType, name, description: stream.description };
      described.onStreamOutput[port] = stream.send;
    }
    if (call) {
      described.definition.calls[port] = { name, description: call.description };
      described.onCall[port] = call.run;
    }
  }
  return described;
}

/**
 * An output keeps its value while Home Assistant does not say one, unless it has got another type of value meanwhile.
 * Keeps the time of a value that has not changed, so that a later value is not taken for an older one. The main port has the
 * time when the state changed, and the others, which come from attributes, the time of the latest update.
 */
function latestOutputs({ mainPort, values, definition }: Description, { changedAt, updatedAt }: EntityState, previous: PortsOfEntity | undefined): PortsOfEntity["outputs"] {
  const outputs: PortsOfEntity["outputs"] = {};
  for (const [name, value] of Object.entries(values)) {
    const before = previous?.outputs[name];
    const isSameType = () => Bun.deepEquals(previous?.definition.outputs[name]?.valueType, definition.outputs[name]?.valueType);
    outputs[name] = before && (Bun.deepEquals(before.value, value) || (value === undefined && isSameType())) ? before : { value, ts: name === mainPort ? changedAt : updatedAt };
  }
  return outputs;
}
