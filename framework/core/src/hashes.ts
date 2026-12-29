import { timingSafeEqual } from "node:crypto";

/** What is kept instead of a secret. A fast hash is enough, because secrets are long and random. */
export function hashOf(secret: string): string {
  return new Bun.CryptoHasher("sha256").update(secret).digest("hex");
}

/** Takes equally long wherever the two differ. */
export function isSameHash(first: string, second: string): boolean {
  return timingSafeEqual(Buffer.from(first, "hex"), Buffer.from(second, "hex"));
}
