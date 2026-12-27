import { createHmac, timingSafeEqual } from "node:crypto";

/** Makes the key of a new agent. It begins with `f1_`, so that somebody who finds it knows what it is for. */
export function createKey(): string {
  return `f1_${crypto.getRandomValues(new Uint8Array(32)).toHex()}`;
}

/** What is saved of a key. The key cannot be found from it, since it is long and random. */
export function hashOfKey(key: string): string {
  return new Bun.CryptoHasher("sha256").update(`f1 agent key: ${key}`).digest("hex");
}

/** Makes what only the plugin knows about a new agent. */
export function createOwnPart(): string {
  return crypto.getRandomValues(new Uint8Array(32)).toHex();
}

/**
 * The secret of the client of the agent. It takes both the key, which only the agent has, and what only the plugin knows. The agent can therefore not connect to F1
 * itself and get around its level, and neither can somebody who reads what is saved.
 */
export function secretOfClient(key: string, ownPart: string): string {
  return createHmac("sha256", ownPart).update(key).digest("hex");
}

/** Takes equally long wherever the two hashes differ. */
export function isSameHash(first: string, second: string): boolean {
  return first.length === second.length && timingSafeEqual(Buffer.from(first), Buffer.from(second));
}
