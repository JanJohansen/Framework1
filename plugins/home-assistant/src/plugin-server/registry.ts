import type { HomeAssistantConnection } from "./home-assistant-connection.ts";

export type Tags = Record<string, string[]>;

/** The fields of the three lists in Home Assistant that are used here. */
export interface EntityEntry {
  entity_id: string;
  area_id: string | null;
  device_id: string | null;
  /** The integration that provides the entity. */
  platform: string;
  entity_category: string | null;
}

export interface DeviceEntry {
  id: string;
  name: string | null;
  name_by_user: string | null;
  area_id: string | null;
  disabled_by: string | null;
  /** Only a child device has one, such as an outlet of a power strip. */
  parent_device_id?: string | null;
  /** Each begins with the integration that the device comes from. */
  identifiers?: unknown[][];
  /** The rest is missing on a child device. */
  manufacturer?: string | null;
  model?: string | null;
  sw_version?: string | null;
}

interface AreaEntry {
  area_id: string;
  name: string;
}

/**
 * What Home Assistant knows about its entities besides their states: devices, rooms and integrations. Read
 * it with `readRegistry`, and again when Home Assistant tells that it has changed.
 */
export interface Registry {
  entities: ReadonlyMap<string, EntityEntry>;
  devices: ReadonlyMap<string, DeviceEntry>;
  areaNames: ReadonlyMap<string, string>;
}

export async function readRegistry(connection: HomeAssistantConnection): Promise<Registry> {
  const [entities, devices, areas] = await Promise.all([
    connection.command("config/entity_registry/list") as Promise<EntityEntry[]>,
    connection.command("config/device_registry/list") as Promise<DeviceEntry[]>,
    connection.command("config/area_registry/list") as Promise<AreaEntry[]>,
  ]);
  return {
    entities: new Map(entities.map((entity) => [entity.entity_id, entity])),
    devices: new Map(devices.map((device) => [device.id, device])),
    areaNames: new Map(areas.map(({ area_id, name }) => [area_id, name])),
  };
}

/** An entity that is not registered has only its domain. */
export function tagsOfEntity({ entities, devices, areaNames }: Registry, entityId: string): Tags {
  const entity = entities.get(entityId);
  const device = devices.get(entity?.device_id ?? "");
  return withoutEmpty({
    room: areaNames.get(entity?.area_id ?? device?.area_id ?? ""),
    device: device && nameOfDevice(device),
    integration: entity?.platform,
    domain: domainOf(entityId),
    category: entity?.entity_category,
  });
}

export function nameOfDevice({ name, name_by_user: nameByUser }: DeviceEntry): string | undefined {
  return nameByUser ?? name ?? undefined;
}

function withoutEmpty(tags: Record<string, string | null | undefined>): Tags {
  const known = Object.entries(tags).filter((tag): tag is [string, string] => Boolean(tag[1]));
  return Object.fromEntries(known.map(([name, value]) => [name, [value]]));
}

/** The part of Home Assistant that an entity belongs to, such as `light` in `light.reading_lamp`. */
export function domainOf(entityId: string): string {
  return entityId.slice(0, entityId.indexOf("."));
}
