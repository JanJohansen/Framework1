/**
 * What an address leads to, as Programs, Architecture and the subscribers of an object say it: the object, and the part of it in words.
 * Plain functions, so that they are the same everywhere and tested without the page.
 */
const singular: Readonly<Record<string, string>> = { outputs: "output", inputs: "input", calls: "call" };

/** The ID of the object, which is the part before the colon. */
export function objectIdIn(address: string): string {
  const colon = address.indexOf(":");
  return colon < 0 ? address : address.slice(0, colon);
}

/** The part of the object: `everything`, `all outputs`, `output on`, `input on` or `call blink`, and the path itself for anything else, such as `config`. */
export function partIn(address: string): string {
  const colon = address.indexOf(":");
  if (colon < 0) return "everything";
  const path = address.slice(colon + 1);
  const [type = "", name] = path.split(".");
  if (!Object.hasOwn(singular, type)) return path;
  return name === undefined ? `all ${type}` : `${singular[type]} ${name}`;
}

/** Whether it leads to an input or a call, which are what a program can ask for. */
export function isAsked(address: string): boolean {
  return /^[^:]*:(inputs|calls)\../.test(address);
}
