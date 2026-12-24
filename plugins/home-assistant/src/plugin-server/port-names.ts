import type { PortsOfEntity } from "./entity-ports.ts";
import { knownTextOf } from "./known-texts.ts";
import { domainOf, type DeviceEntry, type EntityEntry } from "./registry.ts";

/** An entity of a device, with what its ports are named after. */
export interface NamedEntity {
  entityId: string;
  /** What Home Assistant or the user calls the entity, without the name of its device. An entity that is what the device is for often has none. */
  ownName: string | undefined;
  ports: PortsOfEntity;
}

/** Home Assistant calls both the level of a battery and the warning that it is low "Battery". The warning has this name instead. */
export const lowBattery = "Battery low";

/** The names of the ports of the device itself, which no entity can take. */
const ownPorts = ["Available", "Error"];

/**
 * The name of every port of a device, by the ID of the port. Give it the entities in the order of the ports. The first port of
 * an entity has the name of the entity, such as "Power-on level", and the others have it in front, such as "Left brightness".
 * An entity without a name gives its ports the names that they have by themselves: "On" and "Brightness". Two entities never
 * get the same name, so of two buttons that are both called "Button", the second is "Button 2".
 */
export function namesOfPorts(entities: readonly NamedEntity[]): Map<string, string> {
  const names = new Map<string, string>();
  const taken = new Set(ownPorts.map(comparable));
  for (const { entityId, ownName, ports } of entities) {
    const { inputs, outputs, calls } = ports.definition;
    const parts = Object.entries({ ...inputs, ...outputs, ...calls }).map(([port, { name }]) => ({ port, name }));
    if (parts.length === 0) continue;
    const named = (entityName: string | undefined) =>
      parts.map(({ port, name }) => [port, entityName === undefined ? name : port === ports.mainPort ? entityName : `${entityName} ${withSmallStart(name)}`] as const);

    const isFree = (candidate: readonly (readonly [string, string])[]) => candidate.every(([, name]) => !taken.has(comparable(name)));
    const isWarning = outputs[ports.mainPort]?.name === lowBattery;
    const entityName = ownName && isWarning && /battery$/i.test(ownName) ? `${ownName} low` : ownName;
    let chosen = named(entityName);
    const base = entityName ?? inWords(domainOf(entityId));
    for (let number = 1; !isFree(chosen); number++) chosen = named(number === 1 ? base : `${base} ${number}`);
    for (const [port, name] of chosen) {
      names.set(port, name);
      taken.add(comparable(name));
    }
  }
  return names;
}

/**
 * The name of an entity without that of its device in front, which many entities have. The user's own name for it counts
 * first, then one that is easier to understand than the one it came with, and then that one. `undefined` when there is
 * nothing left, as for the light of a lamp.
 */
export function ownNameOf(entity: EntityEntry, device: DeviceEntry): string | undefined {
  if (entity.name) return withoutDevice(entity.name, device);
  const own = knownTextOf(entity)?.name ?? integrationNameOf(entity, device);
  if (domainOf(entity.entity_id) !== "update") return own;
  // Only a name such as "Zigbee firmware" says more than the name of the port does by itself, which is "Update available".
  return own === undefined || /^(firmware|update)$/i.test(own) ? undefined : `${own.replace(/ update$/i, "")} update available`;
}

/** The same, but only what the integration calls it. What the user calls the entity does not matter. */
export function integrationNameOf({ original_name: originalName }: EntityEntry, device: DeviceEntry): string | undefined {
  // Matter numbers its buttons as "Button (1)".
  return withoutDevice(originalName ?? "", device)?.replace(/ \((\d+)\)$/, " $1");
}

function withoutDevice(name: string, device: DeviceEntry): string | undefined {
  let own = name.trim();
  for (const deviceName of [device.name_by_user, device.name]) {
    if (!deviceName || !comparable(own).startsWith(comparable(deviceName))) continue;
    const rest = own.slice(deviceName.length);
    // "Lampshade" does not begin with the name of the device "Lamp".
    if (/^[\p{L}\p{N}]/u.test(rest)) continue;
    own = rest.replace(/^[\s\-–_:]+/, "");
    break;
  }
  return own === "" ? undefined : own.charAt(0).toUpperCase() + own.slice(1);
}

/** A word from Home Assistant as a name, such as "Media player" for `media_player`. */
export function inWords(text: string): string {
  const words = text.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function withSmallStart(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

function comparable(name: string): string {
  return name.toLowerCase();
}
