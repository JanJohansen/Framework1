import { copyFile, mkdir, rm } from "node:fs/promises";
import { createCoreDb, isDiskFull, partIn, type CoreDb, type SavedPart } from "@f1/core-db";
import { F1Error, type PlainRecord } from "@f1/protocol";
import { backupName, createBackupFolder, lastNight, timeIn, type Backup } from "./backup-folder.ts";
import { createFileTickets, requireKey, type OfferedFile } from "./file-tickets.ts";
import type { Hub } from "./hub.ts";
import { logProblem } from "./log-problem.ts";
import type { Notifications } from "./notifications.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";

const backupId = "f1/backup";
/** What the addresses begin with that files are fetched from and sent to. */
const addressStart = "/backups/";

/** In milliseconds. Tests use a shorter one. */
export interface BackupTimes {
  /** How long after the start F1 looks whether a backup is to be made, and how often from then on. */
  backupAfter: number;
}

const usualTimes: BackupTimes = { backupAfter: 60_000 };
/** How long F1 waits after one that failed, since trying can take long and keep the disk busy. */
const tryAgainAfter = 60 * 60_000;
/** The steps whose failure gives a notification. Whoever puts back or downloads a backup sees it on the page where it is done. */
const toldProblems = ["folder", "temporary", "framework1", "history", "deleting"];
/** How many are kept of those that are not made at night, for each part. */
const keptOthers = 3;

/** What was put back the last time that F1 was restarted for it, or why it could not be. */
export type RestoreOutcome = { readonly restored: Backup } | { readonly problem: string };

export interface BackupsOptions {
  hub: Hub;
  coreDb: CoreDb;
  /** Where the backups are. */
  folder: string;
  /** The folder with the files of the plugins. What a plugin has in `backed-up` there is in the backups. */
  pluginFiles?: string;
  /** For files that are not finished or are only on their way. Everything in it is deleted at the start. It must be on the same disk as what is saved. */
  temporaryFolder: string;
  /** Stops everything, puts the file `copy` in the place of what is saved, and starts again. `copy` has been checked, and is in the temporary folder. */
  restartWith(copy: string, backup: Backup): void;
  outcome?: RestoreOutcome;
  /** Notifies administrators when a backup of the night could not be made. */
  notifications?: Notifications;
  times?: Partial<BackupTimes>;
}

/**
 * Makes a backup of what F1 has saved each night, and lets administrators fetch, send and put back backups with the object `f1/backup`. `startBackups` makes the
 * object, and `stop` is finished when nothing more is written. See docs/design/backup.md.
 */
export interface Backups {
  /** Answers a request for a file. `undefined` when the request is about something else. `keepOpen` must be called for one that can take long. */
  respond(request: Request, keepOpen: () => void): Promise<Response> | undefined;
  stop(): Promise<void>;
}

const keptType = (min: number) => ({ type: "number@1", min, step: 1 });
const keyArgument = { valueType: "string@1", description: "A one-time key that the client generates, valid for one minute: /backups/ followed by the key is the URL of the file" };
const backupArgument = { valueType: "string@1", description: "The name of a backup in the list" };
const partType = { type: "enum@1", choices: [{ value: "framework1", name: "Everything but history" }, { value: "history", name: "History" }] };

const backupType = {
  type: ["type@1"],
  description: "Copies of what has been saved",
  definition: {
    outputs: {
      backups: {
        portType: "state",
        valueType: { type: "list@1", items: { type: "record@1", fields: { name: "string@1", part: partType, reason: "string@1", ts: "number@1", bytes: "number@1" } } },
        description: "The backups that there are, the latest first",
      },
      folder: { portType: "state", valueType: "string@1", description: "Where they are, on the computer where Framework1 runs" },
      isRestoring: { portType: "state", valueType: "boolean@1", description: "Whether a backup is being restored" },
      restored: {
        portType: "state",
        valueType: { type: "record@1", fields: { name: "string@1", part: partType, reason: "string@1", ts: "number@1", bytes: "number@1" } },
        description: "The backup that was restored, until Framework1 is restarted",
      },
    },
    config: {
      kept: { valueType: keptType(1), default: 14, name: "Backups that are kept", description: "How many of those that are made each night are kept. The oldest is then deleted" },
      historyKept: { valueType: keptType(0), default: 0, name: "Backups of history that are kept", description: "With 0, history is not copied at night, and backups of it that are there already are left alone. Each takes as much space as the history itself" },
    },
  },
};

export async function startBackups({ hub, coreDb, folder, pluginFiles, temporaryFolder, restartWith, outcome, notifications, times }: BackupsOptions): Promise<Backups> {
  const { backupAfter } = { ...usualTimes, ...times };
  const backups = createBackupFolder(folder);
  const tickets = createFileTickets();
  const copySaved = (part: SavedPart, path: string) => coreDb.copySaved(part, path, pluginFiles);
  /** What is wrong, by what F1 was doing. */
  const problems = new Map<string, string>();
  if (outcome && "problem" in outcome) problems.set("restoring", outcome.problem);
  let isRestoring = false;
  let hasStopped = false;
  let hasRead = false;
  let notBefore = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** One thing at a time, so that nothing is deleted while it is used. A failure is told to whoever waits, and does not stop what comes after. */
  let work: Promise<unknown> = Promise.resolve();
  function inTurn<Result>(step: () => Promise<Result>): Promise<Result> {
    const done = work.then(() => {
      if (hasStopped) throw new F1Error("failed", "Framework1 is stopping");
      return step();
    });
    work = done.catch(() => {});
    return done;
  }

  const shown = () => ({
    backups: { value: backups.list() },
    folder: { value: folder },
    isRestoring: { value: isRestoring },
    error: { value: [...problems.values()] },
    ...(outcome && "restored" in outcome && { restored: { value: outcome.restored } }),
  });
  /** Not to be waited for in a call, since it waits for its turn among the messages. */
  function show() {
    if (hasStopped) return;
    hub.patch(backupId, { outputs: shown() }).catch(logProblem);
    notify();
  }
  const source = await notifications?.ownSource("failed-backups", { name: "Failed backups", description: "Notifies administrators when the backup of the night could not be made" });
  const notify = () =>
    source?.now([...problems].flatMap(([key, problem]) => (toldProblems.includes(key) ? [{ key, title: "There is a problem with the backups", text: problem, level: "warning", to: ["role:administrator"], about: backupId, leadsTo: "#/admin" }] : [])));

  /** Remembers why something failed, for as long as it has not succeeded. */
  async function telling(what: string, start: string, step: () => Promise<unknown>): Promise<boolean> {
    try {
      await step();
      problems.delete(what);
      return true;
    } catch (error) {
      if (!hasStopped) problems.set(what, `${start} ${textOf(error)}`);
      return false;
    }
  }

  /** A disk that is gone must not keep the rest of F1 from working, so it is tried again until it is there. */
  async function readFolder() {
    if (!hasRead) hasRead = await telling("folder", "The folder with the backups cannot be used.", backups.read);
    return hasRead;
  }

  async function makeNightly() {
    if (!(await readFolder())) return;
    const config = (await hub.get(`${backupId}:config`)) as { kept: number; historyKept: number };
    const night = lastNight(Date.now());
    for (const [part, kept] of [["framework1", config.kept], ["history", config.historyKept]] as const) {
      if (kept === 0) {
        problems.delete(part);
        continue;
      }
      const isThere = backups.list().some((backup) => backup.part === part && backup.reason === "nightly" && backup.ts >= night);
      if (!isThere && Date.now() >= notBefore) {
        const hasWorked = await telling(part, "The backup of the night could not be made.", async () => {
          try {
            await backups.add(part, "nightly", Date.now(), (path) => copySaved(part, path));
          } catch (error) {
            // Nothing has been recorded yet, which is as it should be in a new home.
            if (!(error instanceof F1Error && error.code === "not-found")) throw error;
          }
        });
        if (!hasWorked) notBefore = Date.now() + tryAgainAfter;
      }
      await telling("deleting", "An old backup could not be deleted.", () => backups.keepLatest(part, "nightly", kept));
    }
  }

  /** Without it, F1 runs and only the backups are missing, so it is tried again until it can be made. */
  const makeTemporaryFolder = () => telling("temporary", "Backups cannot be made, downloaded, uploaded or restored.", () => mkdir(temporaryFolder, { recursive: true }));

  async function review() {
    const before = JSON.stringify(shown());
    await makeTemporaryFolder();
    await inTurn(makeNightly).catch(() => {});
    if (JSON.stringify(shown()) !== before) show();
    if (!hasStopped) timer = setTimeout(review, backupAfter);
  }

  function find(name: unknown): Backup {
    const backup = backups.list().find((each) => each.name === name);
    if (!backup) throw new F1Error("not-found", `There is no backup called "${name}"`);
    return backup;
  }

  /** The path of a new file there. The folder is made when it is missing, since the disk can have been full before. */
  async function newTemporary(): Promise<string> {
    await mkdir(temporaryFolder, { recursive: true });
    return `${temporaryFolder}/${crypto.randomUUID()}`;
  }
  const removeFile = (path: string) => rm(path, { force: true }).catch(() => {});

  /** The administrator who asked is told in `error`, since it can take longer than anybody waits for an answer. */
  async function restore(backup: Backup) {
    let copy: string | undefined;
    const hasWorked = await telling("restoring", "The backup could not be restored, and nothing has been changed.", async () => {
      copy = await newTemporary();
      await copyFile(backups.pathOf(backup.name)!, copy);
      if ((await partIn(copy)) !== backup.part) throw new Error("It has something else in it than its name says");
      if (backup.part === "framework1") await tryToOpen(copy);
      // Older ones are deleted only at the next start, since the one that is put back can be among them.
      await backups.add(backup.part, "before-restoring", Date.now(), (path) => copySaved(backup.part, path)).catch((error) => {
        if (!(error instanceof F1Error && error.code === "not-found")) throw error;
      });
    });
    if (hasWorked) return restartWith(copy!, backup);
    if (copy !== undefined) await removeFile(copy);
    isRestoring = false;
    show();
  }

  const calls: OwnCalls = {
    prepareDownload: {
      definition: { description: "Lets the client download a backup", arguments: { backup: backupArgument, key: keyArgument } },
      async carryOut(_name, { backup, key }) {
        const { name } = find(backup);
        tickets.add(key as string, { download: Promise.resolve({ path: backups.pathOf(name)!, name, isTemporary: false }) });
      },
    },
    prepareCopy: {
      definition: { description: "Lets the client download a copy of the current data. The copy is not kept", arguments: { part: { valueType: partType }, key: keyArgument } },
      async carryOut(_name, { part, key }) {
        requireKey(key as string);
        const path = await newTemporary();
        // It can take seconds, so the browser waits for it, and not the messages of everybody.
        const download = inTurn(async (): Promise<OfferedFile> => {
          await copySaved(part as SavedPart, path);
          return { path, name: backupName(part as SavedPart, "downloaded", Date.now()), isTemporary: true };
        });
        void telling("download", "The copy could not be made.", () => download).then(show);
        tickets.add(key as string, { download }, () => void download.then(() => removeFile(path), () => {}));
      },
    },
    prepareUpload: {
      definition: { description: "Lets the client upload a backup, which is then in the list", arguments: { key: keyArgument } },
      async carryOut(_name, { key }) {
        tickets.add(key as string, { upload: true });
      },
    },
    restore: {
      definition: {
        description: "Restores a backup. Framework1 first makes a backup of the current data, and then restarts. Changes to the same part since the backup was made are lost",
        arguments: { backup: backupArgument },
      },
      async carryOut(_name, { backup }, change) {
        const found = find(backup);
        if (isRestoring) throw new F1Error("conflict", "A backup is already being restored");
        isRestoring = true;
        problems.delete("restoring");
        await change({ outputs: shown() } satisfies PlainRecord);
        return async () => void inTurn(() => restore(found)).catch(() => {});
      },
    },
  };

  async function send(download: Promise<OfferedFile>): Promise<Response> {
    let file: OfferedFile;
    try {
      file = await download;
    } catch (error) {
      return new Response(textOf(error), { status: 500 });
    }
    const { path, name, isTemporary } = file;
    const headers = { "Content-Type": "application/vnd.sqlite3", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" };
    if (!isTemporary) return new Response(Bun.file(path), { headers });
    async function* content() {
      try {
        yield* Bun.file(path).stream();
      } finally {
        await removeFile(path);
      }
    }
    return new Response(content(), { headers });
  }

  async function receive(request: Request): Promise<Response> {
    let path: string | undefined;
    try {
      path = await newTemporary();
      const writer = Bun.file(path).writer();
      try {
        // A piece at a time, since a history can be larger than the memory.
        for await (const piece of request.body ?? []) {
          writer.write(piece);
          await writer.flush();
        }
      } finally {
        await writer.end();
      }
      const part = await partIn(path);
      const made = timeIn(new URL(request.url).searchParams.get("name") ?? "") ?? Date.now();
      await inTurn(async () => {
        await backups.add(part, "uploaded", made, (target) => copyFile(path!, target));
        await backups.keepLatest(part, "uploaded", keptOthers);
      });
      show();
      return new Response(null, { status: 204 });
    } catch (error) {
      return new Response(textOf(error), { status: 400 });
    } finally {
      // SQLite makes the others when it looks into a file that was copied while F1 used it.
      if (path !== undefined) for (const ending of ["", "-wal", "-shm"]) await removeFile(path + ending);
    }
  }

  await rm(temporaryFolder, { recursive: true, force: true }).catch(() => {});
  await makeTemporaryFolder();
  if (await readFolder()) for (const part of ["framework1", "history"] as const) await telling("deleting", "An old backup could not be deleted.", () => backups.keepLatest(part, "before-restoring", keptOthers));

  hub.answerCalls(backupId, calls);
  await hub.announce("type/backup@1", { ...backupType, definition: { ...backupType.definition, calls: definitionOf(calls) } });
  await hub.announce(backupId, { type: ["backup@1"], name: "Backup", outputs: shown(), calls: callsOn(calls) });
  notify();
  timer = setTimeout(review, backupAfter);

  return {
    respond(request, keepOpen) {
      const { pathname } = new URL(request.url);
      if (!pathname.startsWith(addressStart)) return undefined;
      const ticket = tickets.take(pathname.slice(addressStart.length));
      if (ticket && "download" in ticket && request.method === "GET") return (keepOpen(), send(ticket.download));
      if (ticket && "upload" in ticket && request.method === "POST") return (keepOpen(), receive(request));
      return Promise.resolve(new Response("The address is not valid any more", { status: 404 }));
    },
    async stop() {
      clearTimeout(timer);
      hasStopped = true;
      tickets.clear();
      await work;
    },
  };
}

/** Fails if F1 could not start with this file. It also brings a file from an older version up to date. */
async function tryToOpen(file: string): Promise<void> {
  await createCoreDb({ file }).close();
}

function textOf(error: unknown): string {
  if (isDiskFull(error)) return "The disk is full";
  return error instanceof Error ? error.message : String(error);
}
