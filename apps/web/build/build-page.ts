import { readdir, stat } from "node:fs/promises";
import { buildForDailyUse } from "./build-for-daily-use.ts";
import { usualPageFolder } from "./finished-folders.ts";

const packages = `${import.meta.dir}/../../../packages`;
const web = `${import.meta.dir}/..`;

/** Everything that the finished page is made from. */
const files = [`${web}/index.html`, `${web}/package.json`];
const folders = [`${web}/src`, `${web}/public`, `${web}/build`, `${packages}/sdk/src`, `${packages}/protocol/src`];

/**
 * Builds the page if it has not been built since its source code changed, and returns the folder with the
 * finished files. Vite is loaded only when there is something to build.
 */
export async function buildPageIfNeeded(): Promise<string> {
  const builtAt = await modifiedAt(`${usualPageFolder}/index.html`);
  if (builtAt === undefined || builtAt < (await newestChange())) {
    const { viteConfig } = await import("./vite-config.ts");
    console.log("Building the web page");
    await buildForDailyUse({ ...viteConfig, logLevel: "warn" });
  }
  return usualPageFolder;
}

async function newestChange(): Promise<number> {
  const contents = await Promise.all(folders.map(async (folder) => (await readdir(folder, { recursive: true })).map((path) => `${folder}/${path}`)));
  // A folder changes when a file in it is removed.
  const times = await Promise.all([...files, ...folders, ...contents.flat()].map(modifiedAt));
  return Math.max(...times.map((time) => time ?? 0));
}

/** `undefined` if it does not exist. */
async function modifiedAt(path: string): Promise<number | undefined> {
  return stat(path).then(
    ({ mtimeMs }) => mtimeMs,
    () => undefined,
  );
}
