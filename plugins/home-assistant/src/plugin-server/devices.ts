import type { Changes, Client, OwnedObject } from "@f1/sdk";
import { device as deviceType } from "../types/device.ts";
import { replacingPatch } from "./patches.ts";
import { nameOfDevice, type DeviceEntry, type Registry, type Tags } from "./registry.ts";

/**
 * An object for each device in Home Assistant, and the tag `device-id`, which leads from an entity to its
 * device. `show` is given the registry each time it has been read. Nothing else may depend on this, since
 * it is not certain that it is useful. To remove it, delete this file, its type and its test, and the
 * lines in `plugin-server.ts` that use it.
 */
export interface Devices {
  /** Announces, changes and removes objects, so that they fit the registry. */
  show(registry: Registry): void;
  /** The tag for an entity, according to the registry that was shown last. */
  tagsOf(entityId: string): Tags;
  /** Whether the entity belongs to a device that is shown. Only such an entity gets an object. */
  holds(entityId: string): boolean;
  /** What is wrong with all devices, or `undefined` when nothing is. */
  setTrouble(trouble: string | undefined): void;
}

type DeviceObject = OwnedObject<[typeof deviceType], {}>;

/** What has been sent about a device. */
interface Shown {
  name: string | undefined;
  tags: Tags;
  /** `undefined` for what Home Assistant does not know. */
  outputs: Record<OutputName, string | undefined>;
}

const outputNames = ["manufacturer", "model", "softwareVersion"] as const;
type OutputName = (typeof outputNames)[number];

export function createDevices(f1: Client): Devices {
  const objects = new Map<string, { object: DeviceObject; shown: Shown }>();
  let entityDevices = new Map<string, string>();
  let trouble: string | undefined;

  function showDevice(id: string, next: Shown) {
    const existing = objects.get(id);
    if (!existing) {
      const { name, tags } = next;
      const outputs = { ...changedOutputs({}, next.outputs, undefined), error: { value: trouble === undefined ? [] : [trouble] } };
      const object = f1.announce(`device/${id}`, { type: [deviceType], name, tags, outputs });
      objects.set(id, { object, shown: next });
      return;
    }
    const { object, shown } = existing;
    existing.shown = next;
    const changes: Changes<[typeof deviceType], {}> = {};
    if (next.name !== shown.name) changes.name = next.name ?? null;
    if (!Bun.deepEquals(next.tags, shown.tags)) changes.tags = replacingPatch(shown.tags, next.tags) as Changes["tags"];
    if (!Bun.deepEquals(next.outputs, shown.outputs)) changes.outputs = changedOutputs(shown.outputs, next.outputs, null);
    if (Object.keys(changes).length > 0) object.patch(changes);
  }

  return {
    show(registry) {
      const enabled = [...registry.devices.values()].filter(({ disabled_by }) => !disabled_by);
      const ids = new Set(enabled.map(({ id }) => id));
      const entities = [...registry.entities.values()].filter(({ device_id }) => ids.has(device_id ?? ""));
      entityDevices = new Map(entities.map(({ entity_id, device_id }) => [entity_id, device_id!]));

      const entitiesByDevice = Map.groupBy(entities, ({ device_id }) => device_id!);
      for (const device of enabled) {
        const integrations = [...(entitiesByDevice.get(device.id) ?? []).map(({ platform }) => platform), ...integrationsIn(device)];
        const room = registry.areaNames.get(device.area_id ?? "");
        const parent = device.parent_device_id;
        showDevice(device.id, {
          name: nameOfDevice(device),
          tags: {
            ...(room && { room: [room] }),
            ...(integrations.length > 0 && { integration: [...new Set(integrations)].sort() }),
            ...(parent && ids.has(parent) && { "device-id": [objectId(parent)] }),
          },
          outputs: {
            manufacturer: device.manufacturer || undefined,
            model: device.model || undefined,
            softwareVersion: device.sw_version || undefined,
          },
        });
      }
      for (const [id, { object }] of [...objects]) {
        if (ids.has(id)) continue;
        object.remove();
        objects.delete(id);
      }
    },

    tagsOf(entityId): Tags {
      const id = entityDevices.get(entityId);
      if (id === undefined) return {};
      return { "device-id": [objectId(id)] };
    },

    holds(entityId) {
      return entityDevices.has(entityId);
    },

    setTrouble(next) {
      if (next === trouble) return;
      trouble = next;
      for (const { object } of objects.values()) object.patch({ outputs: { error: { value: next === undefined ? [] : [next] } } });
    },
  };
}

/** Only the outputs that are different, so that the others keep their time. `gone` stands for one that is no longer known. */
function changedOutputs<Gone>(previous: Partial<Shown["outputs"]>, next: Shown["outputs"], gone: Gone) {
  const changed: { [Name in OutputName]?: { value: string } | Gone } = {};
  for (const name of outputNames) {
    const value = next[name];
    if (value !== previous[name]) changed[name] = value === undefined ? gone : { value };
  }
  return changed;
}

/** The whole ID of the object of a device, by which a query can find what belongs to it. */
function objectId(deviceId: string): string {
  return `home-assistant/device/${deviceId}`;
}

/** Also known for a device that has no entities. */
function integrationsIn({ identifiers = [] }: DeviceEntry): string[] {
  return identifiers.map(([integration]) => integration).filter((integration) => typeof integration === "string");
}
