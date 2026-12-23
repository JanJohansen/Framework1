export type Attributes = Record<string, unknown>;

const secretName = /token|password|passwd|secret|api_?key|private_?key|credential/i;
/** A parameter with a token, or a name and password before the address of the computer. */
const secretInAddress = /[?&][^=&#]*(token|sig|signature|key|password|secret)=|:\/\/[^/\s@]+:[^/\s@]*@/i;

/**
 * What everybody who is connected to F1 may see of the attributes. Whoever has the token of a camera, for
 * example, can look through it without logging in. Attributes without a value are left out as well, since
 * nothing in F1 can have the value `null`.
 */
export function visibleAttributes(attributes: Attributes): Attributes {
  const visible = Object.entries(attributes).filter(([name, value]) => value !== null && !secretName.test(name) && !isSecret(value));
  return Object.fromEntries(visible.map(([name, value]) => [name, visiblePart(value)]));
}

/** A patch that turns the previous attributes into the next. A patch keeps what it does not mention, so what is gone must be `null`. */
export function replacingPatch(previous: Attributes, next: Attributes): Attributes {
  const patch: Attributes = {};
  for (const name of Object.keys(previous)) {
    if (!Object.hasOwn(next, name)) patch[name] = null;
  }
  for (const [name, value] of Object.entries(next)) {
    const before = previous[name];
    patch[name] = isAttributes(value) && isAttributes(before) ? replacingPatch(before, value) : value;
  }
  return patch;
}

function visiblePart(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((item) => !isSecret(item)).map(visiblePart);
  return isAttributes(value) ? visibleAttributes(value) : value;
}

function isSecret(value: unknown): boolean {
  return typeof value === "string" && secretInAddress.test(value);
}

function isAttributes(value: unknown): value is Attributes {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
