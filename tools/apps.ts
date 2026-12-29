import { dirname, resolve } from "node:path";
import { finishFiles, loadApp, pluginsOf } from "../framework/server/src/index.ts";

const root = resolve(import.meta.dir, "..");
const find = (pattern: string) => [...new Bun.Glob(pattern).scanSync({ cwd: root })].map((path) => `${root}/${path}`).sort();

/** A part of the tests with a browser. */
export interface BrowserTest {
  /** What it is called in the command, such as `explorer-panel`. No other part has the same name. */
  readonly part: string;
  /** Where its file is. */
  readonly folder: string;
}

/** The tests with a browser of all apps in the repo. */
export function browserTests(): BrowserTest[] {
  return find("apps/*/browser-test/*.browser.ts").map((file) => ({ part: file.split(/[\\/]/).at(-1)!.replace(".browser.ts", ""), folder: dirname(file) }));
}

/** Makes the page and the UI of the plugins of all apps, so that parts that run at the same time do not all do it. */
export async function finishAllApps(): Promise<void> {
  for (const file of find("apps/*/src/app.ts")) {
    const app = await loadApp(file);
    await finishFiles(app, pluginsOf(app));
  }
}
