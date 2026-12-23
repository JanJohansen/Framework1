import { F1Error } from "@f1/protocol";

/** Where F1 is, and who the client is. */
export interface ClientSettings {
  /** The address of the hub, such as `ws://localhost:4100`. */
  url: string;
  /** What the IDs of the client's objects begin with. */
  name: string;
  description?: string;
  /** Proves that a client is the one that was approved under its name. */
  secret?: string;
}

/** What may exist outside the program. The SDK runs both in Bun and in browsers. */
interface Surroundings {
  process?: { env: Record<string, string | undefined> };
  location?: { protocol: string; host: string };
  localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
}

/** Fills in what the author has left out: from F1 for a plugin that it has started, and from the browser for a page. */
export function completeSettings(given: Partial<ClientSettings>): ClientSettings {
  const { process, location, localStorage } = globalThis as unknown as Surroundings;
  const { F1_ADDRESS: url, F1_NAME: name, F1_SECRET: secret } = process?.env ?? {};
  let found: Partial<ClientSettings> = {};
  if (url && name) found = { url, name, secret };
  else if (location && localStorage) {
    found = {
      url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/f1`,
      name: remembered(localStorage, "f1.name", () => `browser-${randomText(2)}`),
      secret: remembered(localStorage, "f1.secret", () => randomText(32)),
    };
  }

  const settings = { ...found, ...given };
  const missing = (["url", "name"] as const).filter((setting) => !settings[setting]);
  if (missing.length > 0) {
    throw new F1Error("invalid", `connect needs ${missing.join(" and ")}. Only a plugin that F1 has started, or a page that it serves, can leave them out`);
  }
  return settings as ClientSettings;
}

/** All tabs of a browser are the same client, so it makes each of these only once. */
function remembered(storage: NonNullable<Surroundings["localStorage"]>, key: string, create: () => string): string {
  const existing = storage.getItem(key);
  if (existing) return existing;
  const created = create();
  storage.setItem(key, created);
  return created;
}

/** `getRandomValues` also exists on a page without encryption, unlike `crypto.randomUUID`. */
function randomText(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
