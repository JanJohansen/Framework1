/**
 * Starts all of F1. `--development` serves the page with Vite, which updates it while it is edited.
 * Otherwise the finished page is served, after it and the UI of the plugins have been built if their source code has changed.
 * `--demo` adds a plugin with made-up objects.
 */
import { chosenBackupFolder, usualDataFolder } from "./data-folder.ts";
import { startForDevelopment } from "./development.ts";
import { finishFiles } from "./finished-files.ts";
import { pluginsFor } from "./installed-plugins.ts";
import { startServer } from "./server.ts";

/** Such as `f1.home.arpa, tablet.home.arpa`. */
const names = (process.env.F1_NAMES ?? "").split(",").map((name) => name.trim()).filter(Boolean);
const usual = { names, port: Number(process.env.F1_PORT || 4100), dataFolder: usualDataFolder, backupFolder: chosenBackupFolder };
const isDevelopment = process.argv.includes("--development");
const plugins = pluginsFor(process.argv);
const server = isDevelopment ? await startForDevelopment({ ...usual, plugins }) : await startServer({ ...usual, ...(await finishFiles(plugins)) });

console.log(`Framework1 is running${isDevelopment ? " for development" : ""}. Open ${server.address}`);
if (server.networkAddresses.length > 0) console.log(`On other devices in the home: ${server.networkAddresses.join(" or ")}`);

let isStopping = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) {
  process.on(signal, async () => {
    if (isStopping) return;
    isStopping = true;
    await server.stop();
    process.exit(0);
  });
}
