import type { TypeDefinition } from "@f1/sdk";
import { camera, climate, colorLight, colorTemperatureLight, cover, device as deviceType, dimmableLight, fan, light, lock, mediaPlayer, pushButton, sensor, siren, switchable, vacuum, weather } from "@home/sdk";
import { isButton } from "./buttons.ts";
import type { EntityPart } from "./entity-parts.ts";
import type { EntityState } from "./entity-states.ts";
import type { PortsOfEntity } from "./entity-ports.ts";
import { integrationNameOf } from "./port-names.ts";
import { domainOf, type DeviceEntry, type EntityEntry } from "./registry.ts";

/** What an entity of each domain says that its device is. The other domains say nothing about it. */
const typesByDomain: Record<string, TypeDefinition> = {
  binary_sensor: sensor,
  camera,
  climate,
  cover,
  fan,
  lock,
  media_player: mediaPlayer,
  sensor,
  siren,
  vacuum,
  weather,
};

/** The shared types that fit an entity, what it is first. Those of a lamp also depend on what the lamp can do. */
export function typesOfEntity(entityId: string, state: EntityState, parts: readonly EntityPart[]): TypeDefinition[] {
  const domain = domainOf(entityId);
  if (domain === "event") return isButton(state) ? [pushButton] : [];
  if (domain === "switch") return [switchable];
  if (domain !== "light") return typesByDomain[domain] ? [typesByDomain[domain]] : [];
  const has = (name: string) => parts.some(({ part }) => part === name);
  // The ports are shown in the order of the types.
  return [
    light,
    switchable,
    ...(has("brightness") ? [dimmableLight] : []),
    ...(has("colorTemperature") ? [colorTemperatureLight] : []),
    ...(has("color") ? [colorLight] : []),
  ];
}

/** The name of a switch that says no more than that it turns its device on and off, such as "Socket 1". */
const plainSwitchName = /^(switch|socket|outlet|plug|relay|power)( \d+)?$/i;

/**
 * The entity that a device is for, if it is a lamp or an outlet. Its ports get the names that the shared types promise, such as `on`, while
 * the ports of all others are named after their entities. It is decided by what Home Assistant has registered, and neither by the states
 * nor by a name that the user has given, since the name of a port must stay the same: values are recorded under it.
 *
 * Home Assistant gives the entity that a device is for no name of its own. A device with several lamps or outlets, all with names, has none.
 */
export function mainEntityOf(entities: readonly EntityEntry[], device: DeviceEntry): string | undefined {
  const nameOf = (entity: EntityEntry) => integrationNameOf(entity, { ...device, name_by_user: null });
  const candidates = (domain: string) => entities.filter((entity) => domainOf(entity.entity_id) === domain && tellsTypeOfDevice(entity));
  const lights = candidates("light");
  const switches = candidates("switch");
  const among = lights.length > 0 ? lights : switches;
  const unnamed = among.filter((entity) => nameOf(entity) === undefined);
  if (unnamed.length === 1) return unnamed[0]!.entity_id;
  const [only, ...others] = among;
  if (only === undefined || others.length > 0) return undefined;
  // A switch with a name can be for something else, such as whether new devices may join.
  return lights.length > 0 || plainSwitchName.test(nameOf(only) ?? "") ? only.entity_id : undefined;
}

/** Whether the entity can tell what its device is. One of its settings, or something for finding faults, cannot. */
export function tellsTypeOfDevice({ entity_category: category, disabled_by: disabledBy }: EntityEntry): boolean {
  return category === null && !disabledBy;
}

/** An entity of a device, with what decides which types it gives the device. */
interface TypedEntity {
  ports: Pick<PortsOfEntity, "types">;
  tellsType: boolean;
  isMain: boolean;
}

/**
 * The types of a device, from its entities in the order of importance. A type that promises ports is given only for the main entity,
 * whose ports have the promised names. Most devices also measure something, so only a device that is nothing else is a sensor. A power strip is not, although it has no
 * main entity.
 */
export function typesOfDevice(entities: readonly TypedEntity[]): TypeDefinition[] {
  const types = new Set<TypeDefinition>();
  for (const { ports, tellsType, isMain } of entities) {
    if (!tellsType) continue;
    for (const type of ports.types) if (isMain || !hasPorts(type)) types.add(type);
  }
  if (entities.some(({ ports, tellsType }) => tellsType && ports.types.some((type) => type !== sensor))) types.delete(sensor);
  return [...types, deviceType];
}

function hasPorts({ inputs, outputs, calls }: TypeDefinition): boolean {
  return [inputs, outputs, calls].some((ports) => ports !== undefined);
}

/**
 * The ports of the main entity with the names that the shared types promise: `on` instead of `light-reading_lamp-on`.
 */
export function withSharedNames(ports: PortsOfEntity): PortsOfEntity {
  const shortName = (port: string) => ports.sharedNames[port] ?? port;
  const renamed = <Port>(record: Record<string, Port>) => Object.fromEntries(Object.entries(record).map(([port, value]) => [shortName(port), value]));
  const { inputs, outputs, calls } = ports.definition;
  return {
    ...ports,
    mainPort: shortName(ports.mainPort),
    definition: { inputs: renamed(inputs), outputs: renamed(outputs), calls: renamed(calls) },
    inputs: renamed(ports.inputs),
    calls: renamed(ports.calls),
    onInput: renamed(ports.onInput),
    onCall: renamed(ports.onCall),
    onStreamOutput: renamed(ports.onStreamOutput),
    outputs: renamed(ports.outputs),
  };
}

/** Whether one of the types describes the port already. The object then leaves it out of its own definition, since F1 finds it in the type. */
export function isDescribed(types: readonly TypeDefinition[], part: "inputs" | "outputs" | "calls", port: string): boolean {
  return types.some((type) => Object.hasOwn(type[part] ?? {}, port));
}
