import type { ValueTypeReference } from "@f1/sdk";
import type { PortDefinition, PortsOfEntity } from "./entity-ports.ts";
import type { EntityEntry } from "./registry.ts";

/** The policy that fits each type of value. A text, a colour and a moment are not recorded. */
const policyByType: Record<string, string> = { "number@1": "measurement", "boolean@1": "on-off", "enum@1": "on-off" };

/**
 * The policy that the plugin suggests for recording an output, or `undefined` when it suggests to leave it. What the home does is recorded.
 * Settings hardly change, and what is for finding faults changes often and is seldom looked at, so an administrator has to choose them. A
 * battery is the exception: Home Assistant has it among the latter, and when it will be empty is seen from its history.
 */
export function suggestedRecording({ portType, valueType }: PortDefinition, { isBattery }: PortsOfEntity, category: EntityEntry["entity_category"]): string | undefined {
  if (category !== null && !(category === "diagnostic" && isBattery)) return undefined;
  return portType === "event" ? "log" : policyByType[nameOf(valueType)];
}

function nameOf(valueType: ValueTypeReference): string {
  if (typeof valueType === "string") return valueType;
  return "type" in valueType ? String(valueType.type) : "";
}
