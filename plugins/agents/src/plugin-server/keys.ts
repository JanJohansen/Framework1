import { timingSafeEqual } from "node:crypto";

/** Makes the key of a new agent. It begins with `f1_`, so that somebody who finds it knows what it is for. */
export function createKey(): string {
  return `f1_${crypto.getRandomValues(new Uint8Array(32)).toHex()}`;
}

/** What is saved of a key. The key cannot be found from it, since it is long and random. */
export function hashOfKey(key: string): string {
  return digest("key", key);
}

/** The secret of the client of the agent. It is made from the key each time, and cannot be found from the hash that is saved. */
export function secretFromKey(key: string): string {
  return digest("secret", key);
}

/** Takes equally long wherever the two hashes differ. */
export function isSameHash(first: string, second: string): boolean {
  return first.length === second.length && timingSafeEqual(Buffer.from(first), Buffer.from(second));
}

/** What it is used for is a part of what is hashed, so that one of them says nothing about the other. */
function digest(use: string, key: string): string {
  return new Bun.CryptoHasher("sha256").update(`f1 agent ${use}: ${key}`).digest("hex");
}
