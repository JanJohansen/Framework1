import { isRecord, type PlainRecord } from "./patches.ts";

const secretName = /token|password|passwd|secret|api_?key|private_?key|credential/i;
/** A parameter with a token, or a name and password before the address of the computer. */
const secretInAddress = /[?&][^=&#]*(token|sig|signature|key|password|secret)=|:\/\/[^/\s@]+:[^/\s@]*@/i;

/**
 * What everybody who is connected to F1 may see of the attributes. Whoever has the token of a camera, for
 * example, can look through it without logging in. Attributes without a value are left out as well, since
 * nothing in F1 can have the value `null`.
 */
export function visibleAttributes(attributes: PlainRecord): PlainRecord {
  const visible = Object.entries(attributes).filter(([name, value]) => value !== null && !secretName.test(name) && !isSecret(value));
  return Object.fromEntries(visible.map(([name, value]) => [name, visiblePart(value)]));
}

function visiblePart(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((item) => !isSecret(item)).map(visiblePart);
  return isRecord(value) ? visibleAttributes(value) : value;
}

function isSecret(value: unknown): boolean {
  return typeof value === "string" && secretInAddress.test(value);
}
