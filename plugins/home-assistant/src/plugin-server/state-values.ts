import type { ValueTypeReference } from "@f1/sdk";
import type { EntityState } from "./entity-states.ts";
import { inWords } from "./port-names.ts";

/** How the text that Home Assistant sends as a state is turned into a value. */
interface StateReader {
  valueType: ValueTypeReference;
  /** `undefined` if the text does not fit the value type. */
  read(text: string): unknown;
  /** What the text should have been, for the error. */
  expected: string;
}

/** What the text means. Neither is there if Home Assistant does not know the state. */
export interface ReadState {
  value?: unknown;
  problem?: string;
}

const switchableDomains = ["light", "switch", "input_boolean", "fan", "automation", "script", "siren", "humidifier", "remote"];
const onOffDomains = ["binary_sensor", "schedule", "calendar", "update"];
const numberDomains = ["number", "input_number", "counter"];
const choiceDomains = ["select", "input_select"];
/** Their state is when they were last used or updated, except for `datetime`, which is a moment itself. */
const momentDomains = ["button", "input_button", "scene", "datetime", "image", "notify", "tts", "stt", "conversation", "ai_task"];

const text: StateReader = { valueType: "string@1", read: (state) => state, expected: "a text" };
export const onOff: StateReader = {
  valueType: "boolean@1",
  read: (state) => (state === "on" ? true : state === "off" ? false : undefined),
  expected: "on or off",
};
export const moment: StateReader = { valueType: "date-time@1", read: readMoment, expected: "a date and time" };
const date: StateReader = { valueType: "date@1", read: (state) => (isDate(state) ? state : undefined), expected: "a date" };
const time: StateReader = {
  valueType: "time@1",
  read: (state) => (/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(state) ? state : undefined),
  expected: "a time",
};

/** Whether the entity can be turned on and off. It then has the output `on` of `switchable@1` instead of a `state`. */
export function isSwitchable(domain: string): boolean {
  return switchableDomains.includes(domain);
}

/** The rules in `docs/design/home-assistant.md` for what the state of an entity is. */
export function readerFor(domain: string, { state, attributes }: EntityState): StateReader {
  if (onOffDomains.includes(domain)) return onOff;
  if (numberDomains.includes(domain)) return numberWith(attributes.unit_of_measurement);
  if (choiceDomains.includes(domain)) return choiceOf(attributes.options);
  if (momentDomains.includes(domain)) return moment;
  if (domain === "date") return date;
  if (domain === "time") return time;
  if (domain === "sensor") return readerForSensor(attributes);
  // A group has the states of its members, which can be anything.
  if (domain === "group" && onOff.read(state) !== undefined) return onOff;
  return text;
}

export function readState({ read, expected }: StateReader, { state }: EntityState): ReadState {
  if (state === "unknown" || state === "unavailable") return {};
  const value = read(state);
  return value === undefined ? { problem: `Home Assistant sent "${state}", which is not ${expected}` } : { value };
}

function readerForSensor({ device_class: deviceClass, state_class: stateClass, unit_of_measurement: unit, options }: EntityState["attributes"]): StateReader {
  if (deviceClass === "date") return date;
  if (deviceClass === "timestamp" || deviceClass === "uptime") return moment;
  if (deviceClass === "enum") return choiceOf(options);
  // All other classes are measurements.
  return deviceClass || stateClass || unit ? numberWith(unit) : text;
}

function numberWith(unit: unknown): StateReader {
  return {
    valueType: typeof unit === "string" && unit !== "" ? { type: "number@1", unit } : "number@1",
    read: (state) => (state.trim() !== "" && Number.isFinite(Number(state)) ? Number(state) : undefined),
    expected: "a number",
  };
}

/** Without a list of choices, there is nothing to choose from. */
function choiceOf(options: unknown): StateReader {
  if (!Array.isArray(options) || options.length === 0) return text;
  return {
    valueType: { type: "enum@1", choices: options.map((option) => choiceFor(String(option))) },
    read: (state) => (options.includes(state) ? state : undefined),
    expected: "one of the choices",
  };
}

/** Many integrations give their choices as words in code, such as `max_plus`. They get a name that can be read. */
function choiceFor(value: string): { value: string; name?: string } {
  return /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(value) ? { value, name: inWords(value) } : { value };
}

/** Only with a time zone, since the text could otherwise mean different moments. */
function readMoment(state: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(state)) return undefined;
  const milliseconds = Date.parse(state);
  return Number.isNaN(milliseconds) ? undefined : Math.trunc(milliseconds);
}

/** The check of the form alone would accept the 30th of February. */
function isDate(state: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(state)) return false;
  const day = new Date(`${state}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(state);
}
