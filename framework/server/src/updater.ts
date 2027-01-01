import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { isDiskFull } from "@f1/core-db";
import type { Supervisor } from "./supervisor.ts";

/** Where the folders that F1 shares with the updater are in the container. */
export const updaterFolder = "/updater";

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
 * write in its own. `updaterIn` makes it, with the folder that both are in. The updater itself is in the Compose file of the app.
 *
 * - `asked/version` has the commit that F1 wants, a space, and something that tells this request from others.
 * - `answered/state` has that line again, then `downloading`, `starting`, `started` or `failed`, and then why it failed.
 * - `answered/log` has that line too, and then the output of the updater and of Docker. An updater from an older Compose file does not write it.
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

/**
 * Writes the output of the updater in the log of F1, until the returned function is called. The F1 that asked for a version is stopped before the updater
 * is finished, so the file `position` says how many lines have been read, and the new version continues from there.
 */
export function followUpdaterLog(folder: string, position: string, write: Supervisor["write"], lookEvery = 1000): () => void {
  const file = `${folder}/answered/log`;
  let hasStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** What the file looked like when it was last read. */
  let seen: string | undefined;
  let done: { request: string; lines: number } | undefined;

  async function look() {
    const found = await stat(file).catch(() => undefined);
    const now = found && `${found.mtimeMs} ${found.size}`;
    if (now === undefined || now === seen) return;
    done ??= ((await Bun.file(position).json().catch(() => undefined)) as typeof done) ?? { request: "", lines: 0 };
    const [request, ...lines] = (await readFile(file, "utf8")).split("\n");
    // The last one is empty, or is only half written.
    lines.pop();
    if (hasStopped) return;
    seen = now;
    const from = done.request === request ? done.lines : 0;
    if (!request || lines.length <= from) return;
    for (const text of lines.slice(from)) write({ source: "f1/update", isError: false, text });
    done = { request, lines: lines.length };
    await mkdir(dirname(position), { recursive: true });
    await writeFile(position, JSON.stringify(done));
  }
  async function lookAgain() {
    await look().catch((error) => void (isDiskFull(error) || console.error("The output of the updater could not be read", error)));
    if (!hasStopped) timer = setTimeout(lookAgain, lookEvery);
  }
  void lookAgain();
  return () => {
    hasStopped = true;
    clearTimeout(timer);
  };
}
