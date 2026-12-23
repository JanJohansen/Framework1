/**
 * Starts all of F1. `--development` serves the page with Vite, which updates it while it is edited.
 * Otherwise the finished page is served, after it and the UI of the plugins have been built if their source code has changed.
 */
import { usualDataFolder } from "./data-folder.ts";
import { finishFiles } from "./finished-files.ts";
import { installedPlugins } from "./installed-plugins.ts";
import { startServer } from "./server.ts";

const port = Number(process.env.F1_PORT || 4100);
const stop = process.argv.includes("--development") ? await startForDevelopment() : await startForDailyUse();

let isStopping = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) {
  process.on(signal, async () => {
    if (isStopping) return;
    isStopping = true;
    await stop();
    process.exit(0);
  });
}

async function startForDailyUse(): Promise<() => Promise<void>> {
  const server = await startServer({ port, dataFolder: usualDataFolder, ...(await finishFiles(installedPlugins)) });
  console.log(`Framework1 is running. Open ${server.address}`);
  if (server.networkAddresses.length > 0) console.log(`On other devices in the home: ${server.networkAddresses.join(" or ")}`);
  return server.stop;
}

async function startForDevelopment(): Promise<() => Promise<void>> {
  const { addressWhileEditing, startDevelopmentPage } = await import("@f1/web");
  // Nothing is compiled here, because Vite stops showing edits in a program that it has also built something in.
  const plugins = installedPlugins.map(({ uiFile, ...plugin }) => ({ ...plugin, ...(uiFile !== undefined && { ui: addressWhileEditing(uiFile) }) }));
  const server = await startServer({ port, plugins, dataFolder: usualDataFolder });
  const page = await startDevelopmentPage(server.hubUrl);
  console.log(`Framework1 is running for development. Open ${page.address}`);
  return async () => {
    await page.stop();
    await server.stop();
  };
}
