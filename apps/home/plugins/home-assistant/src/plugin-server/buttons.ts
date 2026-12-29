import type { ValueTypeReference } from "@f1/sdk";
import type { EntityState } from "./entity-states.ts";
import type { PortsOfEntity } from "./entity-ports.ts";
import { inWords } from "./port-names.ts";
import { domainOf, type EntityEntry } from "./registry.ts";

/** What the types of press are called. Integrations have their own words for the same, so some of these have the same name. */
const pressNames: Record<string, string> = {
  press: "Pressed",
  pressed: "Pressed",
  ring: "Pressed",
  single: "Pressed once",
  double: "Pressed twice",
  triple: "Pressed 3 times",
  quadruple: "Pressed 4 times",
  many: "Pressed many times",
  initial_press: "Pressed down",
  short_release: "Released",
  release: "Released",
  hold: "Held down",
  long_press: "Held down",
  long_release: "Released after it was held down",
};

/** The name of what an event says, such as "Pressed twice" for `multi_press_2`. */
function nameOfEvent(eventType: string): string {
  const times = Number(/^multi_press_(\d+)$/.exec(eventType)?.[1]);
  if (times >= 1) return times === 1 ? "Pressed once" : times === 2 ? "Pressed twice" : `Pressed ${times} times`;
  return pressNames[eventType] ?? inWords(eventType);
}

function eventTypesIn({ event_types: eventTypes }: EntityState["attributes"]): string[] {
  return Array.isArray(eventTypes) ? eventTypes.map(String) : [];
}

/** Everything that an event entity can say, as a choice with names that can be read. */
export function valueTypeOfEvent({ attributes }: EntityState): ValueTypeReference {
  const eventTypes = eventTypesIn(attributes);
  if (eventTypes.length === 0) return "string@1";
  return { type: "enum@1", choices: eventTypes.map((value) => ({ value, name: nameOfEvent(value) })) };
}

/** Whether the events of an event entity are presses of a button. Home Assistant also has events of other types, such as from a backup. */
export function isButton({ attributes }: EntityState): boolean {
  if (attributes.device_class === "button" || attributes.device_class === "doorbell") return true;
  return eventTypesIn(attributes).some((eventType) => Object.hasOwn(pressNames, eventType) || eventType.startsWith("multi_press_"));
}

/**
 * Whether the entity only says that a button is held down right now. Matter calls it the position of a switch, which is 0 for a button that
 * nobody touches. A device without buttons can have a switch that stays in its position, so that is left as it is.
 */
export function isHeldDown({ platform, translation_key: key }: EntityEntry, ofTheSameDevice: readonly EntityEntry[]): boolean {
  return platform === "matter" && key === "switch_current_position" && ofTheSameDevice.some(({ entity_id }) => domainOf(entity_id) === "event");
}

/**
 * The entry of such an entity as F1 shows it: with a name that says what it is, and beside the buttons, while Home Assistant has
 * it among what is for finding faults.
 */
export function besideButtons(entity: EntityEntry): EntityEntry {
  const number = /\((\d+)\)$/.exec(entity.original_name ?? "")?.[1];
  return { ...entity, entity_category: null, original_name: number === undefined ? "Button is held down" : `Button ${number} is held down` };
}

/** The port of such an entity as yes or no, instead of a position. */
export function asHeldDown(ports: PortsOfEntity): PortsOfEntity {
  const { mainPort, definition, outputs } = ports;
  const described = definition.outputs[mainPort];
  const output = outputs[mainPort];
  if (!described || !output) return ports;
  const { value, ...others } = output;
  return {
    ...ports,
    definition: { ...definition, outputs: { [mainPort]: { ...described, valueType: "boolean@1", description: "Whether the button is held down right now" } } },
    outputs: { [mainPort]: { ...others, ...(typeof value === "number" && { value: value > 0 }) } },
  };
}
