import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import type { SavedPart } from "@f1/core-db";

/** Why a backup is in the folder: it was made at night, F1 made it before it put back another, or an administrator uploaded it. */
export type BackupReason = "nightly" | "before-restoring" | "uploaded";

/** What the name of a backup says. `ts` is when it was made. */
export interface BackupName {
  readonly part: SavedPart;
  readonly reason: BackupReason;
  readonly ts: number;
}

export interface Backup extends BackupName {
  /** That of the file, such as `framework1-2026-12-26-030000-nightly.sqlite`. */
  readonly name: string;
  readonly bytes: number;
}

/**
 * The folder with the backups. `createBackupFolder` makes it, and `read` looks at what is there. After that, it knows itself what changes, so
 * that asking for the list does not wake a disk. A file whose name F1 has not given is never shown or deleted.
 */
export interface BackupFolder {
  /** To be called once, before anything else. The folder is made if it does not exist. */
  read(): Promise<void>;
  /** The latest first. */
  list(): readonly Backup[];
  /** Where a backup that is in the list is. `undefined` for any other name. */
  pathOf(name: string): string | undefined;
  /** Adds a backup. `write` makes the file at the path that it is given, and it is seen as a backup only when that has succeeded. */
  add(part: SavedPart, reason: BackupReason, ts: number, write: (path: string) => Promise<void>): Promise<Backup>;
  /** Deletes all but the latest of a part that were made for the same reason. */
  keepLatest(part: SavedPart, reason: BackupReason, count: number): Promise<void>;
}

export function createBackupFolder(folder: string): BackupFolder {
  let backups: Backup[] = [];

  function show(all: Backup[]) {
    backups = all.sort((first, second) => second.ts - first.ts || (first.name < second.name ? -1 : 1));
  }

  return {
    async read() {
      await mkdir(folder, { recursive: true });
      const found: Backup[] = [];
      for (const name of await readdir(folder)) {
        const read = readBackupName(name);
        if (read) found.push({ name, ...read, bytes: (await stat(`${folder}/${name}`)).size });
      }
      show(found);
    },

    list: () => backups,
    pathOf: (name) => (backups.some((backup) => backup.name === name) ? `${folder}/${name}` : undefined),

    async add(part, reason, ts, write) {
      // The names have whole seconds.
      while (backups.some(({ name }) => name === backupName(part, reason, ts))) ts += 1000;
      const name = backupName(part, reason, ts);
      const path = `${folder}/${name}`;
      await mkdir(folder, { recursive: true });
      try {
        // One can be left from when F1 was stopped in the middle of it.
        await rm(`${path}.part`, { force: true });
        await write(`${path}.part`);
        await rename(`${path}.part`, path);
      } catch (error) {
        await rm(`${path}.part`, { force: true }).catch(() => {});
        throw error;
      }
      const backup = { name, ...readBackupName(name)!, bytes: (await stat(path)).size };
      show([...backups, backup]);
      return backup;
    },

    async keepLatest(part, reason, count) {
      for (const { name } of backups.filter((backup) => backup.part === part && backup.reason === reason).slice(count)) {
        await rm(`${folder}/${name}`, { force: true });
        show(backups.filter((backup) => backup.name !== name));
      }
    },
  };
}

const two = (number: number) => String(number).padStart(2, "0");

/** What a name begins with. */
const nameOf: Record<SavedPart, string> = { framework1: "framework1", history: "framework1-history" };

/** Backups of history were called `history-…` until 2026-12-28, and homes have such files. This gives the name that one would have now. */
const nameAsNow = (name: string) => name.replace(/^history-/, `${nameOf.history}-`);

/** The time in it is that of the computer. `reason` is also `downloaded`, for a copy that is not kept in the folder. */
export function backupName(part: SavedPart, reason: BackupReason | "downloaded", ts: number): string {
  const date = new Date(ts);
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join("-");
  return `${nameOf[part]}-${day}-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}-${reason}.sqlite`;
}

/** `undefined` for a name that `backupName` does not give, and has not given before. */
export function readBackupName(name: string): BackupName | undefined {
  const [, history, reason] = /^framework1(-history)?-[\d-]+-(nightly|before-restoring|uploaded)\.sqlite$/.exec(nameAsNow(name)) ?? [];
  const part: SavedPart = history ? "history" : "framework1";
  const ts = timeIn(name);
  // Also a time that does not exist gives another name back.
  if (ts === undefined || backupName(part, reason as BackupReason, ts) !== nameAsNow(name)) return undefined;
  return { part, reason: reason as BackupReason, ts };
}

/** When a backup was made, by its name. A browser can have added something to the end of it. */
export function timeIn(name: string): number | undefined {
  const found = /^framework1(?:-history)?-(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(\d\d)-/.exec(nameAsNow(name));
  if (!found) return undefined;
  const [year, month, day, hours, minutes, seconds] = found.slice(1).map(Number) as [number, number, number, number, number, number];
  return new Date(year, month - 1, day, hours, minutes, seconds).getTime();
}

/** The latest 03:00 that has been. */
export function lastNight(now: number): number {
  const night = new Date(now);
  night.setHours(3, 0, 0, 0);
  if (night.getTime() > now) night.setDate(night.getDate() - 1);
  return night.getTime();
}
