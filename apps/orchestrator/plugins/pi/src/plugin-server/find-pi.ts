import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const insidePackage = ["@earendil-works", "pi-coding-agent", "dist", "cli.js"];

/** The program of Pi, where npm and Bun put it when it is installed for the whole computer. `undefined` when it is not there. */
export function findPi(): string | undefined {
  const onPath = Bun.which("pi");
  // On Linux and macOS, the command is a link to the program itself.
  const linked = onPath && existsSync(onPath) ? realpathSync(onPath) : "";
  const folders = [
    ...(process.env.APPDATA ? [join(process.env.APPDATA, "npm", "node_modules")] : []),
    join(homedir(), ".bun", "install", "global", "node_modules"),
    "/usr/local/lib/node_modules",
    "/usr/lib/node_modules",
    "/opt/homebrew/lib/node_modules",
  ];
  return [...(linked.endsWith("cli.js") ? [linked] : []), ...folders.map((folder) => join(folder, ...insidePackage))].find((path) => existsSync(path));
}

export const notInstalled = "Pi is not installed on this computer. Install it with `npm install -g @earendil-works/pi-coding-agent`, and look again";
