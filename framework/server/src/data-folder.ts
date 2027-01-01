import { mkdirSync } from "node:fs";
import { createCoreDb, type CoreDb, type CoreDbOptions, type RenamedOwners, type SavedPart } from "@f1/core-db";

/** Where an app saves everything that must survive a restart. Git ignores those in the repo. */
export const dataFolderOf = ({ dataFolder }: { readonly dataFolder?: string } = {}): string => process.env.F1_DATA_FOLDER || dataFolder || Bun.fileURLToPath(import.meta.resolve("../../../data"));

/** Where the backups are. It should be on another disk than the data. `undefined` is the usual place in the data folder. */
export const chosenBackupFolder = process.env.F1_BACKUP_FOLDER || undefined;

/**
 * Opens what is saved in the folder. The server and the command for an administrator code can do so at the same time, and only the
 * server gives `withHistory`, `renamedPlugins`, which gives what they have saved its new name, and what is called when the disk is full.
 */
export function openCoreDb(dataFolder: string, { withHistory = false, renamedPlugins, ...whenSaving }: { withHistory?: boolean; renamedPlugins?: RenamedOwners } & Pick<CoreDbOptions, "beforeSaving" | "onDiskFull"> = {}): CoreDb {
  mkdirSync(dataFolder, { recursive: true });
  return createCoreDb({ file: savedFile(dataFolder, "framework1"), renamedOwners: renamedPlugins, ...whenSaving, ...(withHistory && { historyFile: savedFile(dataFolder, "history") }) });
}

/** Where a part of what is saved is. */
export function savedFile(dataFolder: string, part: SavedPart): string {
  return `${dataFolder}/${part}.sqlite`;
}
