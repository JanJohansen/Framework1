import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createAdministratorCode, type UpdateSource } from "@f1/core";
import { connect, type Client } from "@f1/sdk";
import { finishFiles, openCoreDb, runApp, startForDevelopment, startServer, type App, type ChosenPlugin, type MadeUpDisk, type Server, type Supervisor } from "@f1/server";
import { startBrowser, type Browser, type Page } from "./browser.ts";

/** Where each part keeps everything. The command that starts them all gives each a folder, and removes it. */
const givenFolder = process.env.F1_BROWSER_TEST_FOLDER;

/**
 * An app as it is in daily use, with empty saved data and a browser of its own. Get it with `startTestApp`, once for each part of the test, and stop it at the end. An app
 * whose plugins reach something real needs made-up ones first, as Home 1 has.
 */
export interface TestApp {
  /** Where F1 saves everything. A plugin can be put in `plugins` there. */
  readonly dataFolder: string;
  /** Where the page is. */
  readonly address: string;
  /** Opens the page as a new person would, who has not been approved. */
  openPage(): Promise<Page>;
  /** Does the same, and enters an administrator code. */
  openAsAdministrator(): Promise<Page>;
  /** A client without a page that is an administrator. A second one with the same name takes over the first, so another name is given for another device. */
  connectAdministrator(name?: string): Promise<Client>;
  /** What the command on the computer of the server prints. */
  createAdministratorCode(): Promise<string>;
  /** Stops F1 and starts it again at the same address, with the plugins as they then are. `whileAway` runs in between. */
  restart(whileAway?: () => Promise<void>): Promise<void>;
  /** Fails if a page has had a warning or an error that no test has taken from `problems`. */
  stop(): Promise<void>;
}

export interface TestAppOptions {
  app: App;
  /** Other plugins than those of the app, which nobody can then add to. */
  plugins?: readonly ChosenPlugin[];
  /** Whether the UI of the plugins is kept apart from what is made for daily use, for a test with plugins of its own. */
  hasOwnUiFolder?: boolean;
  /** Serves the page with Vite, as `bun run dev` does, instead of the finished one. */
  isDevelopment?: boolean;
  /** Called before F1 starts, such as to save what somebody would have set in Admin. */
  prepare?: (dataFolder: string) => Promise<void>;
  /** Asked each time F1 starts. Without it, F1 tells nobody about new versions. */
  updates?: () => UpdateSource;
  /** Keeps the log, as the supervisor does in daily use. Without it, F1 has no log. */
  supervisor?: Pick<Supervisor, "log" | "write">;
  /** A disk that is full when the test says so. Without it, F1 uses the real one. */
  disk?: MadeUpDisk;
}

export async function startTestApp({ app, plugins, hasOwnUiFolder = false, isDevelopment = false, prepare, updates, supervisor, disk }: TestAppOptions): Promise<TestApp> {
  const folder = givenFolder ?? (await mkdtemp(`${tmpdir()}/f1-browser-test-`));
  const dataFolder = `${folder}/data`;
  await mkdir(dataFolder, { recursive: true });
  await prepare?.(dataFolder);
  // Next to the one of `bun run dev`, which a developer may have running. The page needs a port of its own for the same reason.
  const preparedFolder = `${import.meta.dir}/../../main-frame/node_modules/.vite-browser-test-${app.name}`;
  const uiFolder = hasOwnUiFolder ? `${folder}/plugins` : undefined;
  async function start(port: number) {
    // F1 would make the backup of the night a minute after it has started, in the middle of a test on a slow computer. None of them lasts a day.
    const usual = { port, dataFolder, updates: updates?.(), supervisor, disk, times: { lookEvery: 100, lookAtDiskEvery: 100, connectWithin: 600_000, backupAfter: 24 * 60 * 60_000 } };
    if (plugins === undefined) return runApp({ ...usual, app, isDevelopment, preparedFolder, pagePort: 0 });
    if (isDevelopment) return startForDevelopment({ app, port, dataFolder, plugins, preparedFolder, pagePort: 0 });
    return startServer({ ...usual, access: app.access, ...(await finishFiles(app, plugins, uiFolder)) });
  }
  let server: Server = await start(0);
  const { address, hubUrl } = server;
  const pages: Page[] = [];
  let browser: Browser;
  try {
    browser = await startBrowser(folder);
  } catch (error) {
    await server.stop();
    throw error;
  }

  async function newCode() {
    const coreDb = openCoreDb(dataFolder);
    const code = await createAdministratorCode(coreDb);
    await coreDb.close();
    return code;
  }

  async function openPage() {
    const page = await browser.openPage(address);
    pages.push(page);
    return page;
  }

  return {
    dataFolder,
    address,
    openPage,
    createAdministratorCode: newCode,
    async openAsAdministrator() {
      const page = await openPage();
      await page.type("input", await newCode());
      await page.click("button", "Approve");
      await page.waitUntilGone("h1", "Waiting for approval");
      // It then opens its first entry, which would replace an address that is given before that.
      await page.waitUntil("its first entry", `location.hash !== ""`);
      return page;
    },
    connectAdministrator: (name = "test-administrator") => connect({ url: hubUrl, name, secret: "made-up", onWaiting: async (_, enter) => enter(await newCode()) }),
    async restart(whileAway) {
      await server.stop();
      await whileAway?.();
      server = await start(Number(new URL(hubUrl).port));
    },
    async stop() {
      await browser.close();
      await server.stop();
      if (givenFolder === undefined) await removeFolder(folder);
      const problems = pages.flatMap((page) => page.problems);
      if (problems.length > 0) throw new Error(`The console of a page is not empty:\n${problems.join("\n")}`);
    },
  };
}

/** Saves the settings of a plugin in the data folder. The object itself is not saved, and the plugin announces it when it starts. */
export async function saveConfiguration(dataFolder: string, id: string, config: Record<string, string | number>): Promise<void> {
  const coreDb = openCoreDb(dataFolder);
  await coreDb.set({ id, data: { type: ["plugin-configuration@1"] }, from: id.slice(0, id.indexOf("/")) });
  await coreDb.configure({ id, data: config });
  await coreDb.close();
}

/** Opens a tab of the selected object, such as Configuration. The one that was open stays so when another object is selected. */
export async function openTab(page: Page, name: string): Promise<void> {
  // The tabs move while an object that has just come is still being filled in, and the mouse then hits what is beside the tab.
  const isOpen = `[...document.querySelectorAll('.object [role=tab][aria-selected="true"]')].some((tab) => tab.textContent.includes(${JSON.stringify(name)}))`;
  do {
    await page.click(".object [role=tab]", name);
    await page.standStill();
  } while (!(await page.evaluate(isOpen)));
}

/** Until F1 has done everything that the client has sent, such as to announce an object. */
export async function settle(client: Client): Promise<void> {
  await client.get("nobody/nothing" as string).catch(() => {});
}

/**
 * Until all plugins have come, the entries in the navigation can still move, and a click can hit the one next to it. A page that has just come also opens its
 * first entry, which would replace an address that is given before that.
 */
export function waitForEntries(page: Page, count: number): Promise<void> {
  return page.waitUntil(`${count} entries in the navigation`, `document.querySelectorAll("nav a").length === ${count} && location.hash !== ""`);
}

/** Windows can hold on to the files of a program for a moment after it has ended, and Bun does not try again by itself. */
async function removeFolder(folder: string, triesLeft = 20): Promise<void> {
  try {
    await rm(folder, { recursive: true, force: true });
  } catch (error) {
    if (triesLeft === 0) throw error;
    await Bun.sleep(50);
    await removeFolder(folder, triesLeft - 1);
  }
}
