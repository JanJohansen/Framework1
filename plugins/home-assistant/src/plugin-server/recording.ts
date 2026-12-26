import type { ValueTypeReference } from "@f1/sdk";
import type { PortDefinition, PortsOfEntity } from "./entity-ports.ts";
import type { EntityEntry } from "./registry.ts";

/** A text, a colour and a moment are not recorded. */
const recordedTypes = ["number@1", "boolean@1", "enum@1"];

/**
 * Whether the plugin suggests to record an output, or `undefined` when it suggests nothing. What the home does is recorded.
 * Settings hardly change, and what is for finding faults changes often and is seldom looked at, so an administrator has to choose them. A
 * battery is the exception: Home Assistant has it among the latter, and when it will be empty is seen from its history.
 */
export function suggestedRecording({ portType, valueType }: PortDefinition, { isBattery }: PortsOfEntity, category: EntityEntry["entity_category"]): true | undefined {
  if (category !== null && !(category === "diagnostic" && isBattery)) return undefined;
  return portType === "event" || recordedTypes.includes(nameOf(valueType)) || undefined;
}

function nameOf(valueType: ValueTypeReference): string {
  if (typeof valueType === "string") return valueType;
  return "type" in valueType ? String(valueType.type) : "";
}
