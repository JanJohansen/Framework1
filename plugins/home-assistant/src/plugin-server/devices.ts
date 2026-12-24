import type { Changes, Client, OwnedObject, TypeDefinition } from "@f1/sdk";
import { asHeldDown, besideButtons, isHeldDown } from "./buttons.ts";
import { isDescribed, isPrimary, mainEntityOf, typesOfDevice, withSharedNames } from "./device-types.ts";
import { noContact, type PortsOfEntity } from "./entity-ports.ts";
import { compareImportance } from "./importance.ts";
import { replacingPatch, type PlainRecord } from "./patches.ts";
import { inWords, namesOfPorts, ownNameOf } from "./port-names.ts";
import { knownTextOf } from "./known-texts.ts";
import { notExplained } from "./reading-texts.ts";
import { domainOf, nameOfDevice, type DeviceEntry, type EntityEntry, type Registry, type Tags } from "./registry.ts";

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

type DeviceObject = OwnedObject;

/** An output of the device. A port has the time of its value, and the device's own outputs have none. */
interface Output {
  value?: unknown;
  ts?: number;
}

/** Everything the device has, as it is sent: its types, its description, its definition, and the value of each output. */
interface Snapshot {
  types: TypeDefinition[];
  name: string | undefined;
  description: string | undefined;
  tags: Tags;
  definition: PortsOfEntity["definition"];
  inputs: PortsOfEntity["inputs"];
  onInput: PortsOfEntity["onInput"];
  calls: PortsOfEntity["calls"];
  onCall: PortsOfEntity["onCall"];
  outputs: Record<string, Output>;
}

type PartOfDefinition = keyof PortsOfEntity["definition"];

/** What the registry says about an entity that has a device. */
interface EntityOnDevice {
  deviceId: string;
  /** Its place among all of them, the most important first. It decides the order of the ports. */
  place: number;
  ownName: string | undefined;
  /** Whether it is what its device is for, and not a setting or something for finding faults. */
  isPrimary: boolean;
  /** Whether it is the one entity that the device is for, so that its ports have the names of the shared types. */
  isMain: boolean;
  /** Whether it only says that a button is held down, which Home Assistant has as a position. */
  isHeldDown: boolean;
  /** What its most important port is, where more is known than its state tells. */
  texts: Partial<Record<PartOfDefinition, string>>;
}

/** What is known about one device, and what has been sent about it. */
interface DeviceState {
  object?: DeviceObject;
  name: string | undefined;
  tags: Tags;
  /** What the device is, from its maker, model, software version and integrations. `undefined` when Home Assistant knows none of them. */
  description: string | undefined;
  /** The ports of each entity that belongs to the device. */
  ports: Map<string, PortsOfEntity>;
  sent?: Snapshot;
}

export function createDevices(f1: Client): Devices {
  const devices = new Map<string, DeviceState>();
  /** Every entity that has a device, according to the registry. */
  let registered = new Map<string, EntityOnDevice>();
  /** The ports of each entity that has any, whether it has a device or not. */
  const latest = new Map<string, PortsOfEntity>();
  /** The device that the ports of each entity are on now. */
  const placedOn = new Map<string, string>();
  let trouble: string | undefined;

  /** Sends what the device has now, announcing it again only when its types or its definition have changed. */
  function sync(deviceId: string) {
    const device = devices.get(deviceId);
    if (!device) return;
    const next = snapshotOf(device, trouble, registered);
    const previous = device.sent;
    if (!device.object || !previous || !Bun.deepEquals(previous.definition, next.definition) || !Bun.deepEquals(previous.types, next.types)) {
      device.object = announce(deviceId, next);
    } else {
      const changes = changesBetween(previous, next);
      if (Object.keys(changes).length > 0) device.object.patch(changes);
    }
    device.sent = next;
  }

  /**
   * Puts the ports of an entity on the device it belongs to, and takes them off the device it no longer belongs to.
   * With `sendNow` false, the device is not sent yet, so that `show` can send each device once, with all its ports.
   */
  function place(entityId: string, sendNow = true) {
    const ports = latest.get(entityId);
    const target = ports ? registered.get(entityId)?.deviceId : undefined;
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

  /** Sends what has happened since the last time. What is the first that is known of an entity happened before, so it is not sent. */
  function sendEvents(entityId: string, before: PortsOfEntity["events"], now: PortsOfEntity["events"]) {
    const device = devices.get(placedOn.get(entityId) ?? "");
    for (const [port, { data, ts }] of Object.entries(now)) {
      if (before[port] && ts > before[port].ts) device?.object?.emitAt(ts, port, data);
    }
  }

  return {
    show(registry) {
      const enabled = [...registry.devices.values()].filter(({ disabled_by }) => !disabled_by);
      const ids = new Set(enabled.map(({ id }) => id));
      const onDevices = Map.groupBy([...registry.entities.values()].filter(({ device_id }) => ids.has(device_id ?? "")), ({ device_id }) => device_id!);
      const heldDown = new Set([...onDevices.values()].flatMap((all) => all.filter((entity) => isHeldDown(entity, all)).map(({ entity_id }) => entity_id)));
      const entities = [...onDevices.values()]
        .flat()
        .map((entity) => (heldDown.has(entity.entity_id) ? besideButtons(entity) : entity))
        .sort(compareImportance);
      const entitiesByDevice = Map.groupBy(entities, ({ device_id }) => device_id!);
      const main = new Set([...entitiesByDevice].map(([deviceId, itsEntities]) => mainEntityOf(itsEntities, registry.devices.get(deviceId)!)));
      registered = new Map(
        entities.map((entity, place) => {
          const deviceId = entity.device_id!;
          const isMain = main.has(entity.entity_id);
          // The ports of the main entity have names that say what they are, and not which entity they belong to.
          const ownName = isMain ? undefined : ownNameOf(entity, registry.devices.get(deviceId)!);
          return [entity.entity_id, { deviceId, place, ownName, isPrimary: isPrimary(entity), isMain, isHeldDown: heldDown.has(entity.entity_id), texts: textsOf(entity) }];
        }),
      );

      for (const device of enabled) {
        const integrations = [...(entitiesByDevice.get(device.id) ?? []).map(({ platform }) => platform), ...integrationsIn(device)];
        const room = registry.areaNames.get(device.area_id ?? "");
        const { parent_device_id: parent, via_device_id: via } = device;
        const state: DeviceState = devices.get(device.id) ?? { name: undefined, tags: {}, description: undefined, ports: new Map() };
        state.name = nameOfDevice(device);
        state.tags = {
          ...(room && { room: [room] }),
          ...(parent && ids.has(parent) && { "part-of": [objectId(parent)] }),
          ...(via && ids.has(via) && { "connected-via": [objectId(via)] }),
        };
        state.description = descriptionOf(device, [...new Set(integrations)].sort());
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
      const before = latest.get(entityId)?.events ?? {};
      if (ports) latest.set(entityId, ports);
      else latest.delete(entityId);
      place(entityId);
      sendEvents(entityId, before, ports?.events ?? {});
    },

    setTrouble(next) {
      if (next === trouble) return;
      trouble = next;
      for (const deviceId of devices.keys()) sync(deviceId);
    },
  };

  /** The announcement of the device, with its description, its ports and the value of each output. */
  function announce(deviceId: string, next: Snapshot): DeviceObject {
    return f1.announce(`device/${deviceId}`, {
      type: next.types,
      name: next.name,
      description: next.description,
      tags: next.tags,
      definition: next.definition,
      inputs: next.inputs,
      onInput: next.onInput,
      calls: next.calls,
      onCall: next.onCall,
      outputs: next.outputs,
    } as never) as DeviceObject;
  }
}

/**
 * Everything the device has, from its own facts and from the ports of each entity on it. The ports are in the
 * order of the places in `registered`, which the Explorer keeps. What the types describe is not in the definition.
 */
function snapshotOf({ name, description, tags, ports }: DeviceState, trouble: string | undefined, registered: ReadonlyMap<string, EntityOnDevice>): Snapshot {
  const definition: Snapshot["definition"] = { inputs: {}, outputs: {}, calls: {} };
  const inputs: Snapshot["inputs"] = {};
  const onInput: Snapshot["onInput"] = {};
  const calls: Snapshot["calls"] = {};
  const onCall: Snapshot["onCall"] = {};
  const outputs: Record<string, Output> = {};
  const placeOf = (entityId: string) => registered.get(entityId)?.place ?? registered.size;
  const inOrder = [...ports]
    .sort(([first], [second]) => placeOf(first) - placeOf(second))
    .map(([entityId, entityPorts]) => ({ entityId, entity: registered.get(entityId), entityPorts: asShown(entityPorts, registered.get(entityId)) }));
  const types = typesOfDevice(inOrder.map(({ entity, entityPorts }) => ({ ports: entityPorts, isPrimary: entity?.isPrimary ?? false, isMain: entity?.isMain ?? false })));
  const names = namesOfPorts(inOrder.map(({ entityId, entity, entityPorts }) => ({ entityId, ownName: entity?.ownName, ports: entityPorts })));
  for (const { entity, entityPorts } of inOrder) {
    for (const part of ["inputs", "outputs", "calls"] as const) {
      const text = entity?.texts[part];
      const undescribed = Object.entries(entityPorts.definition[part]).filter(([port]) => !isDescribed(types, part, port));
      const named = undescribed.map(([port, described]) => [
        port,
        { ...described, name: names.get(port), ...(text !== undefined && port === entityPorts.mainPort && { description: text }) },
      ]);
      Object.assign(definition[part], Object.fromEntries(named));
    }
    Object.assign(inputs, entityPorts.inputs);
    Object.assign(onInput, entityPorts.onInput);
    Object.assign(calls, entityPorts.calls);
    Object.assign(onCall, entityPorts.onCall);
    Object.assign(outputs, entityPorts.outputs);
  }
  // Without a connection, no input or call can be used, whichever entity it belongs to.
  if (trouble !== undefined) for (const usable of [inputs, calls]) for (const port of Object.keys(usable)) usable[port] = null;
  // A device with entities is available when Home Assistant can reach one of them. One without any has nothing to say.
  // Its port is the last of the definition, so that the device lists what its entities have first.
  if (ports.size > 0) {
    definition.outputs.available = { portType: "state", valueType: "boolean@1", name: "Available", description: "Whether Home Assistant can reach the device" };
    outputs.available = { value: trouble === undefined && [...ports.values()].some(({ reachable }) => reachable) };
  }
  outputs.error = { value: trouble === undefined ? problemsOf(inOrder.map(({ entityPorts }) => entityPorts), names) : [trouble] };
  return { types, name, description, tags, definition, inputs, onInput, calls, onCall, outputs };
}

/** The ports of an entity as its device shows them, which depends on what else the device has. */
function asShown(ports: PortsOfEntity, entity: EntityOnDevice | undefined): PortsOfEntity {
  if (entity?.isMain) return withSharedNames(ports);
  return entity?.isHeldDown ? asHeldDown(ports) : ports;
}

/** What is wrong with the entities of a device, each with the name of its most important port. When Home Assistant has contact with none of them, that is said once. */
function problemsOf(entities: readonly PortsOfEntity[], names: ReadonlyMap<string, string>): string[] {
  const problems = entities.filter(({ problem }) => problem !== undefined);
  const withPorts = entities.filter(({ mainPort }) => names.has(mainPort));
  if (problems.length > 0 && problems.length === withPorts.length && problems.every(({ problem }) => problem === noContact)) return [noContact];
  return problems.map(({ mainPort, problem }) => `${names.get(mainPort)}: ${problem}`);
}

/** What the registry knows about what an entity is: that it is in the list of known ones, or that it is a setting although it looks like a switch. */
function textsOf(entity: EntityEntry): EntityOnDevice["texts"] {
  const known = knownTextOf(entity)?.text;
  if (known !== undefined) return { inputs: known, outputs: known, calls: known };
  if (domainOf(entity.entity_id) !== "switch" || entity.entity_category !== "config") return {};
  return { inputs: `Turns this setting on or off. ${notExplained}`, outputs: `Whether this setting is on. ${notExplained}` };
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
    else if (!Bun.deepEquals(previous.outputs[name], after)) outputs[name] = patchOf(after);
  }
  if (Object.keys(outputs).length > 0) changes.outputs = outputs as Changes["outputs"];
  if (!Bun.deepEquals(previous.inputs, next.inputs)) changes.inputs = next.inputs as Changes["inputs"];
  if (!Bun.deepEquals(previous.calls, next.calls)) changes.calls = next.calls as Changes["calls"];
  return changes;
}

/** The value of an output as it is patched: a value that is gone is `null`. */
function patchOf(after: Output): PlainRecord {
  return { value: after.value ?? null, ...(after.ts !== undefined && { ts: after.ts }) };
}

/** What the device is, such as "Signify LCA001, software 1.122.2, through Hue". `undefined` when Home Assistant knows none of it. */
function descriptionOf({ manufacturer, model, sw_version }: DeviceEntry, integrations: readonly string[]): string | undefined {
  // Some makers put their name in the model too.
  const namesMaker = manufacturer && model?.toLowerCase().startsWith(`${manufacturer.toLowerCase()} `);
  const parts = [namesMaker ? model : [manufacturer, model].filter(Boolean).join(" ")];
  if (sw_version) parts.push(`software ${sw_version}`);
  if (integrations.length > 0) parts.push(`through ${[...new Set(integrations.map(nameOfIntegration))].join(" and ")}`);
  const text = parts.filter(Boolean).join(", ");
  return text === "" ? undefined : text.charAt(0).toUpperCase() + text.slice(1);
}

/** Integrations whose name is not simply their ID in words. Home Assistant does not give the name together with the device. */
const integrationNames: Record<string, string> = {
  cast: "Google Cast",
  denonavr: "Denon AVR",
  dlna_dmr: "DLNA",
  esphome: "ESPHome",
  google_translate: "Google Translate",
  hacs: "HACS",
  hassio: "Home Assistant",
  heos: "HEOS",
  homekit_controller: "HomeKit",
  met: "Met.no",
  mobile_app: "the Home Assistant app",
  mqtt: "MQTT",
  sabnzbd: "SABnzbd",
  smartthings: "SmartThings",
  smlight: "SMLIGHT",
  tplink: "TP-Link",
  unifi: "UniFi",
  upnp: "UPnP",
  upnp_host: "UPnP",
  webostv: "LG webOS",
  xiaomi_ble: "Xiaomi Bluetooth",
  zha: "Zigbee (ZHA)",
  zwave_js: "Z-Wave",
};

function nameOfIntegration(integration: string): string {
  return integrationNames[integration] ?? inWords(integration);
}

/** The whole ID of the object of a device, by which a query can find what belongs to it. */
function objectId(deviceId: string): string {
  return `home-assistant/device/${deviceId}`;
}

/** Also known for a device that has no entities. */
function integrationsIn({ identifiers = [] }: DeviceEntry): string[] {
  return identifiers.map(([integration]) => integration).filter((integration) => typeof integration === "string");
}
