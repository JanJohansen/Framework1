import { statfs } from "node:fs/promises";
import type { CoreDb } from "@f1/core-db";
import type { Hub } from "./hub.ts";
import { logProblem } from "./log-problem.ts";
import { roles, type NotificationGiven } from "@f1/protocol";
import type { Notifications } from "./notifications.ts";

const diskId = "f1/disk";
const gigabyte = 1e9;
/** In bytes. Administrators are notified below the first, until there is more than the second, so that the notification does not come and go. */
const lowBelow = 1 * gigabyte;
const lowUntil = 1.5 * gigabyte;
/** In bytes. With less than this, the disk counts as full, since the next change may not fit. */
export const fullBelow = 10e6;

/** In milliseconds. Tests use a shorter one. */
export interface DiskTimes {
  /** How often F1 looks how much is free. */
  lookAtDiskEvery: number;
}

const usualTimes: DiskTimes = { lookAtDiskEvery: 10_000 };

/** How many bytes F1 can still write on the disk with this folder. */
export async function freeBytesAt(folder: string): Promise<number> {
  const { bavail, bsize } = await statfs(folder);
  return bavail * bsize;
}

export interface DiskWatchOptions {
  hub: Hub;
  coreDb: CoreDb;
  /** The folder with everything that is saved. */
  folder: string;
  /** What people call the app. */
  title: string;
  notifications?: Notifications;
  /** A test gives its own. */
  freeBytes?: (folder: string) => Promise<number>;
  times?: Partial<DiskTimes>;
}

/**
 * Watches the disk that everything is saved on. `startDiskWatch` makes the object `f1/disk`, which the page shows a header about while the disk is full, and notifies administrators before that.
 * See docs/design/core-db.md.
 */
export interface DiskWatch {
  /** To be called when something could not be saved because the disk is full. It can be called many times. */
  couldNotSave(): void;
  stop(): void;
}

const diskType = {
  type: ["type@1"],
  description: "The disk that everything is saved on",
  definition: {
    outputs: {
      isFull: { portType: "state", valueType: "boolean@1", description: "Whether changes cannot be saved, since the disk is full" },
      free: { portType: "state", valueType: { type: "number@1", unit: "GB" }, description: "How much is free on the disk. Missing when it is not known" },
      folder: { portType: "state", valueType: "string@1", description: "The data folder, on the computer where Framework1 runs" },
    },
  },
};

export async function startDiskWatch({ hub, coreDb, folder, title, notifications, freeBytes = freeBytesAt, times }: DiskWatchOptions): Promise<DiskWatch> {
  const { lookAtDiskEvery } = { ...usualTimes, ...times };
  let isFull = false;
  let isLow = false;
  let free: number | undefined;
  let hasStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const shown = () => ({ isFull: { value: isFull }, folder: { value: folder }, free: free === undefined ? null : { value: Math.round(free / (gigabyte / 10)) / 10 } });
  const source = await notifications?.ownSource("disk-space", { name: "Disk space", description: "Notifies administrators when the disk is nearly full, and when it is full" });
  let last = "";

  /** Not to be waited for in a call, since it waits for its turn among the messages. */
  function show() {
    if (hasStopped) return;
    const now = JSON.stringify(shown());
    if (now !== last) hub.patch(diskId, { outputs: shown() }).catch(logProblem);
    last = now;
    const common = { to: [roles.administrator], about: diskId };
    const cases: (NotificationGiven & { key: string })[] = [
      ...(isFull ? [{ key: "full", title: "The disk is full", text: `Changes cannot be saved. Free up space on the disk with ${folder}`, level: "alarm" as const, ...common }] : []),
      ...(isLow && !isFull ? [{ key: "low", title: "Less than 1 GB is free on the disk", text: `${title} cannot save changes when the disk is full. Free up space on the disk with ${folder}`, level: "warning" as const, ...common }] : []),
    ];
    // Also when nothing has changed, since notifications that could not be saved, of any source, are then saved.
    source?.now(cases);
  }

  function setFull(next: boolean) {
    if (next === isFull) return;
    isFull = next;
    if (isFull) console.error(`The disk is full. ${title} keeps running, but changes cannot be saved. Free up space on the disk with ${folder}`);
    else console.log("There is space on the disk again, and changes are saved");
  }

  async function look() {
    free = await freeBytes(folder).catch(() => undefined);
    if (free !== undefined) isLow = free < (isLow ? lowUntil : lowBelow);
    if (free !== undefined && free < fullBelow) return setFull(true);
    // Something else can set a limit, such as a quota, so what is free is not enough to know.
    if (isFull && (await coreDb.trySaving().then(() => true, () => false))) setFull(false);
  }
  async function lookAgain() {
    await look();
    if (hasStopped) return;
    show();
    timer = setTimeout(lookAgain, lookAtDiskEvery);
  }

  await look();
  await hub.announce("type/disk@1", diskType);
  await hub.announce(diskId, { type: ["disk@1"], name: "Disk", outputs: Object.fromEntries(Object.entries(shown()).filter(([, output]) => output !== null)) });
  last = JSON.stringify(shown());
  show();
  timer = setTimeout(lookAgain, lookAtDiskEvery);

  return {
    couldNotSave() {
      if (isFull || hasStopped) return;
      setFull(true);
      show();
    },
    stop() {
      hasStopped = true;
      clearTimeout(timer);
    },
  };
}
