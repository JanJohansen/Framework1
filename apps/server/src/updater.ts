import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";

/** In milliseconds. Tests use shorter ones. */
export interface UpdaterTimes {
  /** How often F1 looks for an answer. */
  lookEvery: number;
  /** How long the updater can take to begin. */
  answersWithin: number;
  /** How old its last sign of life can be. It gives one every 10 seconds, also while it works. */
  aliveFor: number;
}

const usualTimes: UpdaterTimes = { lookEvery: 500, answersWithin: 30_000, aliveFor: 60_000 };

/**
 * The container that starts F1 with another version, since F1 has no access to Docker itself. The two talk through files in two folders, and each can only
 * write in its own. `updaterIn` makes it, with the folder that both are in. The updater itself is in docker/f1/docker-compose.yml.
 *
 * - `asked/version` has the commit that F1 wants, a space, and something that tells this request from others.
 * - `answered/state` has that line again, then `downloading`, `starting`, `started` or `failed`, and then why it failed.
 * - `answered/alive` is written again and again.
 */
export interface Updater {
  /** Fails with a text for a person when it does not run. */
  requireRunning(): Promise<void>;
  /** Asks for F1 to be started again with this commit. It never finishes when that works, since this F1 is then stopped. Otherwise it fails with the reason. */
  start(commit: string): Promise<never>;
}

export function updaterIn(folder: string, times: Partial<UpdaterTimes> = {}): Updater {
  const { lookEvery, answersWithin, aliveFor } = { ...usualTimes, ...times };
  const request = `${folder}/asked/version`;

  async function requireRunning() {
    const alive = await stat(`${folder}/answered/alive`).catch(() => undefined);
    if (alive === undefined || Date.now() - alive.mtimeMs > aliveFor) throw new Error("The updater does not run. It is a container beside that of Framework1, in the same Compose file");
  }

  async function failWith(asked: string): Promise<never> {
    const askedAt = Date.now();
    while (true) {
      const [answered, state, ...reason] = (await readFile(`${folder}/answered/state`, "utf8").catch(() => "")).trim().split("\n");
      if (answered === asked) {
        if (state === "failed") throw new Error(reason.join("\n") || "The updater did not say why");
        if (state === "started") throw new Error("The updater is finished, but did not restart Framework1");
      } else if (Date.now() - askedAt > answersWithin) {
        throw new Error("The updater does not answer. Its log says more: docker compose logs updater");
      }
      await requireRunning();
      await Bun.sleep(lookEvery);
    }
  }

  return {
    requireRunning,
    async start(commit) {
      await requireRunning();
      const asked = `${commit} ${crypto.randomUUID()}`;
      try {
        // It gets its name when it is whole, so that the updater never reads half of it.
        await writeFile(`${request}.new`, `${asked}\n`);
        await rename(`${request}.new`, request);
        return await failWith(asked);
      } catch (error) {
        // Otherwise it would be carried out when the updater comes back, and nobody expects it any more.
        await rm(request, { force: true }).catch(() => {});
        throw error;
      }
    },
  };
}
