import type { LiveObject } from "@f1/sdk";

/** One in the list of `f1/backup`, which belongs to F1. */
export interface ShownBackup {
  readonly name: string;
  readonly part: "framework1" | "history";
  readonly reason: string;
  /** When it was made, in milliseconds since 1970 in UTC. */
  readonly ts: number;
  readonly bytes: number;
}

export interface BackupStatus {
  readonly backups: readonly ShownBackup[];
  readonly folder: string;
  readonly isRestoring: boolean;
  /** What was put back when F1 was last started. */
  readonly restored?: ShownBackup;
  /** What is wrong, for the user. */
  readonly problems: readonly string[];
}

/** What the object `f1/backup` says. */
export function readBackups({ outputs }: Pick<LiveObject, "outputs">): BackupStatus {
  const restored = outputs.restored?.value as ShownBackup | undefined;
  return {
    backups: (outputs.backups?.value ?? []) as ShownBackup[],
    folder: String(outputs.folder?.value ?? ""),
    isRestoring: outputs.isRestoring?.value === true,
    ...(restored && { restored }),
    problems: (outputs.error?.value ?? []) as string[],
  };
}

const partTexts = { framework1: "Everything but history", history: "History" };
const reasonTexts: Readonly<Record<string, string>> = { nightly: "Made at night", "before-restoring": "Made before another was put back", uploaded: "Uploaded" };

export const partText = ({ part }: Pick<ShownBackup, "part">): string => partTexts[part];
/** Why it is there. */
export const reasonText = ({ reason }: Pick<ShownBackup, "reason">): string => reasonTexts[reason] ?? reason;
