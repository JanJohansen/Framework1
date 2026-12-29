import { exists, rename, rm } from "node:fs/promises";

/** What Windows answers while another program, such as a virus scanner, has a file in the folder open. */
const passing = ["EPERM", "EACCES", "EBUSY"];

export interface MoveOptions {
  /** How long to go on trying, in milliseconds. */
  longest?: number;
  /** Tests use one that fails. */
  move?(from: string, to: string): Promise<void>;
}

/**
 * Moves a folder that has just been written. Others can look at new files for a moment, so it tries again until they have finished.
 * When another program has put the same folder there meanwhile, that one is kept. Only complete folders come there.
 */
export async function moveFolder(from: string, to: string, { longest = 30_000, move = rename }: MoveOptions = {}): Promise<void> {
  const deadline = performance.now() + longest;
  while (true) {
    try {
      return await move(from, to);
    } catch (error) {
      if (await exists(to)) return rm(from, { recursive: true, force: true });
      if (!passing.includes((error as NodeJS.ErrnoException).code ?? "") || performance.now() > deadline) throw error;
      await Bun.sleep(20);
    }
  }
}
