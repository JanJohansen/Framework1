/**
 * Runs an app, which is all of F1 with the plugins of that app. The first argument is the file that says what the app is. `--development` serves the page with Vite, which updates it while it is edited.
 * Otherwise the finished page is served, after it and the UI of the plugins have been built if their source code has changed.
 * `--template` adds the plugin template, which has made-up objects. `bun start` runs it through `start.ts`, which can start it again with a new version.
 */
import { dirname } from "node:path";
import type { UpdateSource } from "@f1/core";
import { isDiskFull } from "@f1/core-db";
import { appArguments, loadApp } from "./app.ts";
import { chosenBackupFolder, dataFolderOf } from "./data-folder.ts";
import { diskFullCode, restartCode } from "./keep-running.ts";
import { runApp } from "./run-app.ts";
import { findSupervisor } from "./supervisor.ts";
import { followUpdaterLog, updaterFolder } from "./updater.ts";
import { updatesFor, updatesInContainer } from "./updates.ts";

// The first line, so that the beginning of each start is easy to find in the log. It is written here and not by the supervisor, which an update does not replace.
console.log("--------------");

/** Such as `f1.home.arpa, tablet.home.arpa`. */
const names = (process.env.F1_NAMES ?? "").split(",").map((name) => name.trim()).filter(Boolean);
const given = appArguments(process.argv.slice(2));
const { isDevelopment, withTemplate, appFile } = given;
const app = await loadApp(appFile);
const supervisor = await findSupervisor();
const usual = { names, proxy: process.env.F1_PROXY || undefined, isInContainer: process.env.F1_IN_CONTAINER === "1", port: Number(process.env.F1_PORT || app.port || 4100), dataFolder: dataFolderOf(app), backupFolder: chosenBackupFolder };
const updates = await findUpdates();
if (usual.isInContainer && supervisor) followUpdaterLog(updaterFolder, `${usual.dataFolder}/log/updater.json`, supervisor.write);
const server = await runApp({ ...usual, app, updates, withTemplate, isDevelopment, showAdministratorCode, onFirstBrowserApproved, supervisor }).catch(endWhenDiskIsFull);

console.log(`${app.title} is running${isDevelopment ? " for development" : ""}${app.hasPage === false ? `, without a page, at ${server.address}` : `. Open ${server.address}`}`);
if (app.hasPage !== false && server.networkAddresses.length > 0) console.log(`On other devices: ${server.networkAddresses.join(" or ")}`);

const codeCommand = app.administratorCodeCommand ?? "bun run administrator-code";
console.log(`To get an administrator code, which approves a browser as an administrator, run: ${usual.isInContainer ? `docker compose exec f1 ${codeCommand}` : codeCommand}`);

function onFirstBrowserApproved(name: string, address: string): void {
  console.log(`The first browser, client/${name} at ${address}, has been approved as an administrator, since there was none`);
}

/** When only other programs are administrators, no browser can approve this one. can approve it. The code is not in the log, since whoever reads it there could become an administrator. */
function showAdministratorCode(code: string): void {
  (supervisor?.show ?? console.log)(`A browser waits for approval, and no other can approve it. Administrator code: ${code}\nEnter it on the page. It works once, and expires after 10 minutes. Load the page again to get a new one.`);
}

/** Only when somebody is there who starts F1 again. It is called before the page is built, so that a commit meanwhile is seen as new. */
async function findUpdates(): Promise<UpdateSource | undefined> {
  if (isDevelopment) return undefined;
  // An image that somebody makes by hand does not know its commit.
  if (usual.isInContainer) return process.env.F1_VERSION && app.versions ? updatesInContainer(app.versions, process.env.F1_VERSION, process.env.F1_RELEASE || undefined) : undefined;
  return process.send ? updatesFor(appFile, process.argv.slice(2), () => stop(restartCode), supervisor?.write) : undefined;
}

/** In one sentence, since the error itself shows source code and not what to do. */
function endWhenDiskIsFull(error: unknown): never {
  if (!isDiskFull(error)) throw error;
  const place = error instanceof Error && "path" in error && typeof error.path === "string" ? dirname(error.path) : usual.dataFolder;
  console.error(`The disk is full, so ${app.title} cannot save anything and has not started. Free up space on the disk with ${place}${process.send ? `, and ${app.title} starts by itself` : ""}.`);
  process.exit(diskFullCode);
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
  // When it takes long, the log then shows it.
  console.log(`${app.title} is stopping`);
  try {
    await server.stop();
    console.log(`${app.title} has stopped, and everything is saved`);
  } catch (error) {
    if (!isDiskFull(error)) throw error;
    console.error(`${app.title} has stopped. The disk is full, so the values of the last seconds were not saved`);
  }
  process.exit(exitCode);
}
