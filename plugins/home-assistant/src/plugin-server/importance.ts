import { domainOf, type EntityEntry } from "./registry.ts";

/**
 * The domains whose entities are what a device is for, the most important first. A lamp is switched before its
 * power use is read. Domains that are not here come after these.
 */
const domains = [
  "light",
  "switch",
  "fan",
  "climate",
  "cover",
  "lock",
  "media_player",
  "humidifier",
  "siren",
  "remote",
  "vacuum",
  "event",
  "binary_sensor",
  "sensor",
];

const { compare } = new Intl.Collator("en", { numeric: true });

/**
 * Sorts the entities of a device by how much they matter to somebody who looks at it: first what the device
 * is for, then its settings, such as the brightness after a power cut, and last what is only for finding
 * faults. Home Assistant says which entities are settings (`config`) and which are `diagnostic`.
 */
export function compareImportance(first: EntityEntry, second: EntityEntry): number {
  return (
    rankOfCategory(first) - rankOfCategory(second) ||
    rankOfDomain(first) - rankOfDomain(second) ||
    compare(first.entity_id, second.entity_id)
  );
}

function rankOfCategory({ entity_category: category }: EntityEntry): number {
  return category === null ? 0 : category === "config" ? 1 : 2;
}

function rankOfDomain({ entity_id }: EntityEntry): number {
  const rank = domains.indexOf(domainOf(entity_id));
  return rank === -1 ? domains.length : rank;
}
