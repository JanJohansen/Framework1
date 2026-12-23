// The proposed rules: which value type does the state of an entity get?
export type Attributes = Record<string, any>;
export type Classified = { valueType: string; fits: boolean };

const onOffDomains = new Set(["light", "binary_sensor", "switch", "input_boolean", "automation", "script", "fan", "siren", "humidifier", "remote", "schedule", "update"]);
const numberDomains = new Set(["number", "input_number", "counter"]);
const choiceDomains = new Set(["select", "input_select"]);
const momentDomains = new Set(["button", "input_button", "scene", "event", "image", "notify", "tts", "stt", "conversation", "ai_task", "datetime"]);
const notNumeric = new Set(["date", "enum", "timestamp", "uptime"]);

export const domainOf = (entityId: string) => entityId.slice(0, entityId.indexOf("."));

function valueTypeOf(domain: string, attributes: Attributes): string {
  if (onOffDomains.has(domain)) return "boolean@1";
  if (numberDomains.has(domain)) return "number@1";
  if (choiceDomains.has(domain)) return "enum@1";
  if (momentDomains.has(domain)) return "date-time@1";
  if (domain === "date") return "date@1";
  if (domain === "time") return "time@1";
  if (domain === "sensor") {
    const deviceClass = attributes.device_class;
    if (deviceClass === "date") return "date@1";
    if (deviceClass === "timestamp" || deviceClass === "uptime") return "date-time@1";
    if (deviceClass === "enum") return "enum@1";
    if (attributes.state_class || attributes.unit_of_measurement || (deviceClass && !notNumeric.has(deviceClass))) return "number@1";
  }
  return "string@1";
}

function fits(valueType: string, state: string, attributes: Attributes): boolean {
  if (state === "unknown" || state === "unavailable") return true;
  if (valueType === "boolean@1") return state === "on" || state === "off";
  if (valueType === "number@1") return state.trim() !== "" && Number.isFinite(Number(state));
  if (valueType === "enum@1") return Array.isArray(attributes.options) && attributes.options.includes(state);
  if (valueType === "date-time@1") return !Number.isNaN(Date.parse(state));
  if (valueType === "date@1") return /^\d{4}-\d{2}-\d{2}$/.test(state);
  if (valueType === "time@1") return /^\d{2}:\d{2}(:\d{2})?$/.test(state);
  return true;
}

export function classify(entityId: string, state: string, attributes: Attributes): Classified {
  const valueType = valueTypeOf(domainOf(entityId), attributes);
  return { valueType, fits: fits(valueType, state, attributes) };
}
