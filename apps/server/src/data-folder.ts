import { mkdirSync } from "node:fs";
import { createCoreDb, type CoreDb } from "@f1/core-db";

/** Where everything is saved that must survive a restart. Git ignores the one in the repo. */
export const usualDataFolder = process.env.F1_DATA_FOLDER || Bun.fileURLToPath(import.meta.resolve("../../../data"));

/** Opens what is saved in the folder. The server and the command for an administrator code can do so at the same time. */
export function openCoreDb(dataFolder: string): CoreDb {
  mkdirSync(dataFolder, { recursive: true });
  return createCoreDb({ file: `${dataFolder}/framework1.sqlite` });
}
