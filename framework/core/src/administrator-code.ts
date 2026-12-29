import type { CoreDb } from "@f1/core-db";
import { hashOf, isSameHash } from "./hashes.ts";

/** Digits and capital letters without I, L, O and U, which are easily mistaken for others. */
const characters = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const validFor = 10 * 60 * 1000;
const allowedMistakes = 10;

/** The private data in the Core DB under which the code is kept. There is only one at a time. */
const savedAs = "administrator-code";

interface SavedCode {
  hash: string;
  /** Milliseconds since 1970 in UTC. */
  expires: number;
  mistakes: number;
}

/**
 * Makes the code that approves a waiting client and makes it an administrator. It replaces the one before.
 * Only its hash is saved, so it has to be shown to the user now. It goes through the Core DB, so a program
 * other than the server can make it, if it can open the same saved data.
 */
export async function createAdministratorCode(coreDb: CoreDb): Promise<string> {
  const code = [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => characters[byte % characters.length]).join("");
  const saved: SavedCode = { hash: hashOf(code), expires: Date.now() + validFor, mistakes: 0 };
  await coreDb.savePrivate(savedAs, saved);
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/**
 * Whether this is the code. It can be used only once. After too many wrong ones the code is worthless, so
 * that it cannot be found by trying.
 */
export async function useAdministratorCode(coreDb: CoreDb, entered: string): Promise<boolean> {
  const saved = (await coreDb.getPrivate(savedAs)) as SavedCode | undefined;
  if (!saved) return false;
  const isRight = saved.expires > Date.now() && isSameHash(saved.hash, hashOf(asWritten(entered)));
  const mistakes = saved.mistakes + 1;
  const isFinished = isRight || saved.expires <= Date.now() || mistakes >= allowedMistakes;
  await coreDb.savePrivate(savedAs, isFinished ? null : { ...saved, mistakes });
  return isRight;
}

/** Whether there is a code that can still be used. */
export async function hasAdministratorCode(coreDb: CoreDb): Promise<boolean> {
  const saved = (await coreDb.getPrivate(savedAs)) as SavedCode | undefined;
  return saved !== undefined && saved !== null && saved.expires > Date.now();
}

/** People leave out the hyphen, write small letters, and mistake a zero for an O. */
function asWritten(entered: string): string {
  return entered.toUpperCase().replace(/[\s-]/g, "").replaceAll("O", "0").replace(/[IL]/g, "1");
}
