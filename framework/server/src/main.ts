/**
 * Runs an app, which is all of F1 with the plugins of that app. The first argument is the file that says what the app is. `--development` serves the page with Vite, which updates it while it is edited.
 * Otherwise the finished page is served, after it and the UI of the plugins have been built if their source code has changed.
 * `--template` adds the plugin template, which has made-up objects. `bun start` runs it through `start.ts`, which can start it again with a new version.
 */
import type { UpdateSource } from "@f1/core";
import { appArguments, choosePlugins, loadApp } from "./app.ts";
import { chosenBackupFolder, dataFolderOf } from "./data-folder.ts";
import { startForDevelopment } from "./development.ts";
import { finishFiles } from "./finished-files.ts";
import { restartCode } from "./keep-running.ts";
import { startServer } from "./server.ts";
import { updatesFor, updatesInContainer } from "./updates.ts";

/** Such as `f1.home.arpa, tablet.home.arpa`. */
const names = (process.env.F1_NAMES ?? "").split(",").map((name) => name.trim()).filter(Boolean);
const given = appArguments(process.argv.slice(2));
const { isDevelopment, appFile } = given;
const app = await loadApp(appFile);
const usual = { names, proxy: process.env.F1_PROXY || undefined, isInContainer: process.env.F1_IN_CONTAINER === "1", port: Number(process.env.F1_PORT || app.port || 4100), dataFolder: dataFolderOf(app), backupFolder: chosenBackupFolder };
const { chosen: plugins, found } = choosePlugins(app, { ...given, dataFolder: usual.dataFolder });
const updates = await findUpdates();
const server = isDevelopment ? await startForDevelopment({ ...usual, app, plugins, found }) : await startServer({ ...usual, updates, found, ...(await finishFiles(app, plugins)) });

console.log(`${app.title} is running${isDevelopment ? " for development" : ""}${app.hasPage === false ? `, without a page, at ${server.address}` : `. Open ${server.address}`}`);
if (app.hasPage !== false && server.networkAddresses.length > 0) console.log(`On other devices: ${server.networkAddresses.join(" or ")}`);

/** Only when somebody is there who starts F1 again. It is called before the page is built, so that a commit meanwhile is seen as new. */
async function findUpdates(): Promise<UpdateSource | undefined> {
  if (isDevelopment) return undefined;
  // An image that somebody makes by hand does not know its commit.
  if (usual.isInContainer) return process.env.F1_VERSION && app.versions ? updatesInContainer(app.versions, process.env.F1_VERSION, process.env.F1_RELEASE || undefined) : undefined;
  return process.send ? updatesFor(appFile, process.argv.slice(2), () => stop(restartCode)) : undefined;
}

let isStopping = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) {
  process.on(signal, () => stop(0));
}
process.on("message", (message) => message === "stop" && stop(0));
// Whoever started F1 is gone.
process.on("disconnect", () => stop(0));

async function stop(exitCode: number) {
  if (isStopping) return;
  isStopping = true;
  await server.stop();
  process.exit(exitCode);
}
