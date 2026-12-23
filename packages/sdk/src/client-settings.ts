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

/** Together with what the user recognises the client by while it waits for approval. */
export type CompleteSettings = ClientSettings & { code: string };

/** What may exist outside the program. The SDK runs both in Bun and in browsers. */
interface Surroundings {
  process?: { env: Record<string, string | undefined> };
  location?: { protocol: string; host: string };
  localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
}

/** Fills in what the author has left out: from F1 for a plugin that it has started, and from the browser for a page. */
export function completeSettings(given: Partial<ClientSettings>): CompleteSettings {
  const { process, location } = globalThis as unknown as Surroundings;
  const { F1_ADDRESS: url, F1_NAME: name, F1_SECRET: secret } = process?.env ?? {};
  let found: Partial<CompleteSettings> = {};
  if (url && name) found = { url, name, secret };
  else if (location) {
    found = {
      url: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/f1`,
      name: remembered("f1.name", () => `browser-${randomText(2)}`),
      secret: remembered("f1.secret", () => randomText(32)),
      code: remembered("f1.code", createCode),
    };
  }

  const settings = { ...found, ...given };
  const missing = (["url", "name"] as const).filter((setting) => !settings[setting]);
  if (missing.length > 0) {
    throw new F1Error("invalid", `connect needs ${missing.join(" and ")}. Only a plugin that F1 has started, or a page that it serves, can leave them out`);
  }
  return { code: createCode(), ...settings } as CompleteSettings;
}

/**
 * All tabs of a browser are the same client, so it makes each of these only once. A browser can be set to save nothing, and some
 * then fail as soon as `localStorage` is looked at. The page still works, but is a new client each time it is loaded.
 */
function remembered(key: string, create: () => string): string {
  const surroundings = globalThis as unknown as Surroundings;
  let created: string | undefined;
  try {
    const existing = surroundings.localStorage?.getItem(key);
    if (existing) return existing;
    created = create();
    surroundings.localStorage?.setItem(key, created);
  } catch {}
  return created ?? create();
}

/** Six digits in two groups, such as `482 913`, which are easy to compare. */
function createCode(): string {
  const digits = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

/** `getRandomValues` also exists on a page without encryption, unlike `crypto.randomUUID`. */
function randomText(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
