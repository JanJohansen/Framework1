/**
 * The supervisor, which `bun start` and the image for Docker run. It runs an app, starts it again when an administrator has asked for a new version on the page, and keeps the log, since it is still there when
 * the app has failed. The arguments are those of `main.ts`.
 */
import { freeBytesAt, fullBelow } from "@f1/core";
import { appArguments, loadApp } from "./app.ts";
import { dataFolderOf } from "./data-folder.ts";
import { keepRunning } from "./keep-running.ts";
import { openLogFile } from "./log-file.ts";

const programArguments = process.argv.slice(2);
/** `undefined` for an app that cannot be loaded, and then `main.ts` says why. */
const app = await loadApp(appArguments(programArguments).appFile).catch(() => undefined);
const dataFolder = app && dataFolderOf(app);
const f1 = keepRunning(`${import.meta.dir}/main.ts`, programArguments, dataFolder === undefined ? undefined : openLogFile(`${dataFolder}/log/f1.jsonl`), {
  hasSpace: async () => dataFolder === undefined || (await freeBytesAt(dataFolder)) >= fullBelow,
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) process.on(signal, f1.stop);
process.exit(await f1.ended);
