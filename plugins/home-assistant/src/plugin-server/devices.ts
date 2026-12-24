import type { Changes, Client, OwnedObject } from "@f1/sdk";
import type { PortDefinition, PortsOfEntity } from "./entity-ports.ts";
import { device as deviceType } from "../types/device.ts";
import { replacingPatch, type PlainRecord } from "./patches.ts";
import { nameOfDevice, type DeviceEntry, type Registry, type Tags } from "./registry.ts";

/**
 * An object for each device in Home Assistant. The ports of its entities are its own ports, named after each
 * entity, so an entity is found through its device and has no object of its own. `setPorts` is given what
 * an entity has, and the device shows it if the registry says that the entity belongs to one.
 */
export interface Devices {
  /** Announces, changes and removes device objects, as the registry says, and moves the ports of entities to the device they now belong to. */
  show(registry: Registry): void;
  /** The ports of an entity, or `undefined` when it has none any longer, such as when it is gone. */
  setPorts(entityId: string, ports: PortsOfEntity | undefined): void;
  /** What is wrong with all devices, or `undefined` when nothing is. It is an error of each device, without a port. */
  setTrouble(trouble: string | undefined): void;
}

type DeviceObject = OwnedObject<[typeof deviceType], {}>;

/** An output of the device. A port has the time of its value, and the device's own outputs have none. */
interface Output {
  value?: unknown;
  ts?: number;
}

/** Everything the device has, as it is sent: its description, its definition, and the value of each output. */
interface Snapshot {
  name: string | undefined;
  description: string | undefined;
  tags: Tags;
  definition: { inputs: Record<string, PortDefinition>; outputs: Record<string, PortDefinition> };
  inputs: Record<string, {} | null>;
  onInput: PortsOfEntity["onInput"];
  outputs: Record<string, Output>;
}

/** What is known about one device, and what has been sent about it. */
interface DeviceState {
  object?: DeviceObject;
  name: string | undefined;
  tags: Tags;
  /** What the device is, from its maker, model and software version. `undefined` when Home Assistant knows none of them. */
  description: string | undefined;
  /** The ports of each entity that belongs to the device. */
  ports: Map<string, PortsOfEntity>;
  sent?: Snapshot;
}

export function createDevices(f1: Client): Devices {
  const devices = new Map<string, DeviceState>();
  /** The device of each entity that has one, according to the registry. */
  let deviceOfEntity = new Map<string, string>();
  /** The ports of each entity that has any, whether it has a device or not. */
  const latest = new Map<string, PortsOfEntity>();
  /** The device that the ports of each entity are on now. */
  const placedOn = new Map<string, string>();
  let trouble: string | undefined;

  /** Sends what the device has now, announcing it again only when its definition has changed. */
  function sync(deviceId: string) {
    const device = devices.get(deviceId);
    if (!device) return;
    const next = snapshotOf(device, trouble);
    const previous = device.sent;
    if (!device.object || !previous || !Bun.deepEquals(previous.definition, next.definition)) {
      device.object = announce(deviceId, next, previous);
    } else {
      const changes = changesBetween(previous, next);
      if (Object.keys(changes).length > 0) device.object.patch(changes as Changes<[typeof deviceType], {}>);
    }
    device.sent = next;
  }

  /**
   * Puts the ports of an entity on the device it belongs to, and takes them off the device it no longer belongs to.
   * With `sendNow` false, the device is not sent yet, so that `show` can send each device once, with all its ports.
   */
  function place(entityId: string, sendNow = true) {
    const ports = latest.get(entityId);
    const target = ports ? deviceOfEntity.get(entityId) : undefined;
    const current = placedOn.get(entityId);
    if (current !== undefined && current !== target) {
      devices.get(current)?.ports.delete(entityId);
      placedOn.delete(entityId);
      sync(current);
    }
    if (ports === undefined || target === undefined) return;
    const device = devices.get(target);
    if (!device) return;
    device.ports.set(entityId, ports);
    placedOn.set(entityId, target);
    if (sendNow) sync(target);
  }

  return {
    show(registry) {
      const enabled = [...registry.devices.values()].filter(({ disabled_by }) => !disabled_by);
      const ids = new Set(enabled.map(({ id }) => id));
      const entities = [...registry.entities.values()].filter(({ device_id }) => ids.has(device_id ?? ""));
      deviceOfEntity = new Map(entities.map(({ entity_id, device_id }) => [entity_id, device_id!]));

      const entitiesByDevice = Map.groupBy(entities, ({ device_id }) => device_id!);
      for (const device of enabled) {
        const integrations = [...(entitiesByDevice.get(device.id) ?? []).map(({ platform }) => platform), ...integrationsIn(device)];
        const room = registry.areaNames.get(device.area_id ?? "");
        const parent = device.parent_device_id;
        const state: DeviceState = devices.get(device.id) ?? { name: undefined, tags: {}, description: undefined, ports: new Map() };
        state.name = nameOfDevice(device);
        state.tags = {
          ...(room && { room: [room] }),
          ...(integrations.length > 0 && { integration: [...new Set(integrations)].sort() }),
          ...(parent && ids.has(parent) && { "device-id": [objectId(parent)] }),
        };
        state.description = descriptionOf(device);
        devices.set(device.id, state);
      }
      for (const [id, { object }] of [...devices]) {
        if (ids.has(id)) continue;
        object?.remove();
        devices.delete(id);
      }
      // Every port is placed before a device is sent, so that its first announcement has all of them.
      for (const entityId of latest.keys()) place(entityId, false);
      for (const deviceId of ids) sync(deviceId);
    },

    setPorts(entityId, ports) {
      if (ports) latest.set(entityId, ports);
      else latest.delete(entityId);
      place(entityId);
    },

    setTrouble(next) {
      if (next === trouble) return;
      trouble = next;
      for (const deviceId of devices.keys()) sync(deviceId);
    },
  };

  /** The announcement of the device. The on-demand outputs get their values afterwards, so that those who look at them keep what they have. */
  function announce(deviceId: string, next: Snapshot, previous: Snapshot | undefined): DeviceObject {
    const outputs: Record<string, unknown> = {};
    for (const [name, output] of Object.entries(next.outputs)) outputs[name] = isAttributesOutput(name) ? { onDemand: true } : output;
    const object = f1.announce(`device/${deviceId}`, {
      type: [deviceType],
      name: next.name,
      description: next.description,
      tags: next.tags,
      definition: next.definition,
      inputs: next.inputs,
      onInput: next.onInput,
      outputs,
    } as never) as DeviceObject;
    for (const [name, output] of Object.entries(next.outputs)) {
      if (!isAttributesOutput(name)) continue;
      const before = previous?.outputs[name]?.value as PlainRecord | undefined;
      object.patch({ outputs: { [name]: { value: replacingPatch(before ?? {}, output.value as PlainRecord), ts: output.ts } } } as never);
    }
    return object;
  }
}

/** Everything the device has, from its own facts and from the ports of each entity on it. */
function snapshotOf({ name, description, tags, ports }: DeviceState, trouble: string | undefined): Snapshot {
  const definition: Snapshot["definition"] = { inputs: {}, outputs: {} };
  const inputs: Snapshot["inputs"] = {};
  const onInput: Snapshot["onInput"] = {};
  const outputs: Record<string, Output> = {};
  const errors: string[] = trouble === undefined ? [] : [trouble];
  for (const entityPorts of ports.values()) {
    Object.assign(definition.inputs, entityPorts.definition.inputs);
    Object.assign(definition.outputs, entityPorts.definition.outputs);
    Object.assign(inputs, entityPorts.inputs);
    Object.assign(onInput, entityPorts.onInput);
    Object.assign(outputs, entityPorts.outputs);
    errors.push(...entityPorts.error);
  }
  // Without a connection, no input can be used, whichever entity it belongs to.
  if (trouble !== undefined) for (const input of Object.keys(inputs)) inputs[input] = null;
  // A device with entities is available when Home Assistant can reach one of them. One without any has nothing to say.
  if (ports.size > 0) outputs.available = { value: trouble === undefined && [...ports.values()].some(({ reachable }) => reachable) };
  outputs.error = { value: errors };
  return { name, description, tags, definition, inputs, onInput, outputs };
}

/** Only what is different, so that the others keep their time. A value that is gone is `null`. */
function changesBetween(previous: Snapshot, next: Snapshot): Changes {
  const changes: Changes = {};
  if (previous.name !== next.name) changes.name = next.name ?? null;
  if (previous.description !== next.description) changes.description = next.description ?? null;
  if (!Bun.deepEquals(previous.tags, next.tags)) changes.tags = replacingPatch(previous.tags, next.tags) as Changes["tags"];
  const outputs: Record<string, unknown> = {};
  for (const name of new Set([...Object.keys(previous.outputs), ...Object.keys(next.outputs)])) {
    const after = next.outputs[name];
    if (after === undefined) outputs[name] = null;
    else if (!Bun.deepEquals(previous.outputs[name], after)) outputs[name] = patchOf(name, previous.outputs[name], after);
  }
  if (Object.keys(outputs).length > 0) changes.outputs = outputs as Changes["outputs"];
  if (!Bun.deepEquals(previous.inputs, next.inputs)) changes.inputs = next.inputs as Changes["inputs"];
  return changes;
}

/** An attribute is a record that is patched, so that a part the patch does not mention keeps its value. */
function patchOf(name: string, before: Output | undefined, after: Output): PlainRecord {
  if (isAttributesOutput(name)) return { value: replacingPatch((before?.value ?? {}) as PlainRecord, after.value as PlainRecord), ts: after.ts };
  return { value: after.value ?? null, ...(after.ts !== undefined && { ts: after.ts }) };
}

/** The attributes of each entity are the output whose name ends in `-attributes`. */
function isAttributesOutput(name: string): boolean {
  return name.endsWith("-attributes");
}

/** What the device is, such as "Signify LCA001, software 1.122.2". `undefined` when Home Assistant knows none of it. */
function descriptionOf(device: DeviceEntry): string | undefined {
  const maker = [device.manufacturer, device.model].filter(Boolean).join(" ");
  const parts = [maker, device.sw_version ? `software ${device.sw_version}` : ""].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

/** The whole ID of the object of a device, by which a query can find what belongs to it. */
function objectId(deviceId: string): string {
  return `home-assistant/device/${deviceId}`;
}

/** Also known for a device that has no entities. */
function integrationsIn({ identifiers = [] }: DeviceEntry): string[] {
  return identifiers.map(([integration]) => integration).filter((integration) => typeof integration === "string");
}
