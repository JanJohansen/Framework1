import type { HomeAssistantConnection } from "./home-assistant-connection.ts";

export type Tags = Record<string, string[]>;

/** The fields of the three lists in Home Assistant that are used here. */
export interface EntityEntry {
  entity_id: string;
  device_id: string | null;
  /** The integration that provides the entity. */
  platform: string;
  entity_category: string | null;
  /** Who has disabled it, such as the user or the integration. It then has no state. */
  disabled_by?: string | null;
  /** What the user calls it. `null` when the user has not given it a name. */
  name?: string | null;
  /** What the integration calls it. Often missing on the entity that the device is for, such as the light of a lamp. */
  original_name?: string | null;
  /** What the integration calls it in its translations, which is the same in every language. Missing when it has none. */
  translation_key?: string | null;
}

export interface DeviceEntry {
  id: string;
  name: string | null;
  name_by_user: string | null;
  area_id: string | null;
  disabled_by: string | null;
  /** Only a child device has one, such as an outlet of a power strip. */
  parent_device_id?: string | null;
  /** The device that this one is connected through, such as the power strip of an outlet, or the bridge of a lamp. */
  via_device_id?: string | null;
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
    areaNames: new Map(areas.map(({ area_id, name }) => [area_id, name.trim()])),
  };
}

/** Home Assistant keeps the spaces that somebody has written around a name. They cannot be seen, and would put it before all others in a list. */
export function nameOfDevice({ name, name_by_user: nameByUser }: DeviceEntry): string | undefined {
  return nameByUser?.trim() || name?.trim() || undefined;
}

/** The part of Home Assistant that an entity belongs to, such as `light` in `light.reading_lamp`. */
export function domainOf(entityId: string): string {
  return entityId.slice(0, entityId.indexOf("."));
}
