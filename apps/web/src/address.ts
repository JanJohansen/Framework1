/** What the page shows, as it is in the web address after `#`: the name of a plugin, and what belongs to the view of that plugin. */
export interface ViewAddress {
  readonly plugin: string;
  /** Any text, such as the ID of the selected object. */
  readonly path?: string;
}

/** Such as `#/lamps/hue/lamp-3`. Slashes stay as they are, and so do the marks that views put between what they say, so that the address can be read. */
export function addressOf(plugin: string, path?: string): string {
  const parts = path ? [plugin, ...path.split("/")] : [plugin];
  return `#/${parts.map(encoded).join("/")}`;
}

const encoded = (part: string) => encodeURIComponent(part).replace(/%3A|%2C|%3D/g, decodeURIComponent);

/** `undefined` if the address says nothing about what to show. */
export function readAddress(hash: string): ViewAddress | undefined {
  const [, plugin, rest] = /^#\/([^/]+)(?:\/(.*))?$/.exec(hash) ?? [];
  if (plugin === undefined) return undefined;
  return { plugin: decoded(plugin), path: rest ? rest.split("/").map(decoded).join("/") : undefined };
}

/** Somebody can have written the address by hand, and then it is not always possible to decode. */
function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
