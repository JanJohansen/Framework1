import type { HomeAssistantConnection } from "./home-assistant-connection.ts";

/** The fields of the three lists in Home Assistant that are used here. */
interface EntityEntry {
  entity_id: string;
  area_id: string | null;
  device_id: string | null;
  /** The integration that provides the entity. */
  platform: string;
  entity_category: string | null;
}

interface DeviceEntry {
  id: string;
  name: string | null;
  name_by_user: string | null;
  area_id: string | null;
}

interface AreaEntry {
  area_id: string;
  name: string;
}

/**
 * What Home Assistant knows about its entities besides their states: device, room and integration. Read
 * it with `readRegistry`, and ask it for the tags of an entity.
 */
export interface Registry {
  /** An entity that is not registered has only its domain. */
  tagsOf(entityId: string): Record<string, string[]>;
}

export async function readRegistry(connection: HomeAssistantConnection): Promise<Registry> {
  const [entityList, deviceList, areaList] = await Promise.all([
    connection.command("config/entity_registry/list") as Promise<EntityEntry[]>,
    connection.command("config/device_registry/list") as Promise<DeviceEntry[]>,
    connection.command("config/area_registry/list") as Promise<AreaEntry[]>,
  ]);
  const entities = new Map(entityList.map((entity) => [entity.entity_id, entity]));
  const devices = new Map(deviceList.map((device) => [device.id, device]));
  const areaNames = new Map(areaList.map(({ area_id, name }) => [area_id, name]));

  return {
    tagsOf(entityId) {
      const entity = entities.get(entityId);
      const device = devices.get(entity?.device_id ?? "");
      const tags = {
        room: areaNames.get(entity?.area_id ?? device?.area_id ?? ""),
        device: device?.name_by_user ?? device?.name,
        integration: entity?.platform,
        domain: domainOf(entityId),
        category: entity?.entity_category,
      };
      const known = Object.entries(tags).filter((tag): tag is [string, string] => Boolean(tag[1]));
      return Object.fromEntries(known.map(([name, value]) => [name, [value]]));
    },
  };
}

/** The part of Home Assistant that an entity belongs to, such as `light` in `light.reading_lamp`. */
export function domainOf(entityId: string): string {
  return entityId.slice(0, entityId.indexOf("."));
}
