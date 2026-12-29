import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createAdministratorCode, type UpdateSource } from "@f1/core";
import { connect, type Client } from "@f1/sdk";
import type { FakeTeamSpeak } from "@home/teamspeak/fake-teamspeak";
import { startFakeHomeAssistant, type FakeHomeAssistant } from "@home/home-assistant/fake-home-assistant";
import { finishFiles, openCoreDb, pluginsOf, startForDevelopment, startServer, type App, type PluginPackage, type Server } from "@f1/server";
import home1 from "../src/app.ts";
import { startBrowser, type Browser, type Page } from "./browser.ts";

/** Where each part keeps everything. The command that starts them all gives each a folder, and removes it. */
const givenFolder = process.env.F1_BROWSER_TEST_FOLDER;

/**
 * All of F1 as it is in daily use, with a made-up Home Assistant, empty saved data and a browser of its own.
 * Nothing reaches the real ones. Start it once for each part of the test, and stop it at the end.
 */
export interface TestHome {
  readonly homeAssistant: FakeHomeAssistant;
  /** Where the page is. */
  readonly address: string;
  /** Opens the page as a new person would, who has not been approved. */
  openPage(): Promise<Page>;
  /** Does the same, and enters an administrator code. */
  openAsAdministrator(): Promise<Page>;
  /** A client without a page that is an administrator, when flows and dashboards can be called, for what a test needs done from somewhere else. A second one with the same name takes over the first, so another name is given for another device. */
  connectAdministrator(name?: string): Promise<Client>;
  /** What the command on the computer of the server prints. */
  createAdministratorCode(): Promise<string>;
  /** Stops F1 and starts it again at the same address, with the plugins as they then are. `whileAway` runs in between. */
  restart(whileAway?: () => Promise<void>): Promise<void>;
  /** Fails if a page has had a warning or an error that no test has taken from `problems`. */
  stop(): Promise<void>;
}

export interface TestHomeOptions {
  /** In addition to the usual ones. */
  plugins?: readonly PluginPackage[];
  /** A made-up TeamSpeak server that accepts the login `made-up`. Without it, F1 does not have the TeamSpeak plugin. */
  teamSpeak?: FakeTeamSpeak;
  /** The port where agents connect. Without it, F1 does not have the plugin for agents, since each home needs a port of its own. */
  agentsPort?: number;
  /** Serves the page with Vite, as `bun run dev` does, instead of the finished one. */
  isDevelopment?: boolean;
  /** What Home 1 has in this test, such as another look. */
  app?: Partial<App>;
  /** Asked each time F1 starts. Without it, F1 tells nobody about new versions. */
  updates?: () => UpdateSource;
}

export async function startTestHome({ teamSpeak, agentsPort, plugins = [], isDevelopment = false, app: changes, updates }: TestHomeOptions = {}): Promise<TestHome> {
  const app: App = { ...home1, ...changes };
  const folder = givenFolder ?? (await mkdtemp(`${tmpdir()}/f1-browser-test-`));
  const dataFolder = `${folder}/data`;
  await mkdir(dataFolder, { recursive: true });
  const homeAssistant = startFakeHomeAssistant({
    areas: [{ area_id: "living_room", name: "Living room" }, { area_id: "kitchen", name: "Kitchen" }],
    // Each device has the entities that belong to it. The hall plug has two, so its ports are shown together.
    devices: [
      homeDevice("reading-lamp", "Reading lamp", "living_room"),
      homeDevice("ceiling", "Ceiling", "kitchen"),
      homeDevice("hall-plug", "Hall plug", "living_room"),
    ],
    registry: [
      homeEntity("light.reading_lamp", "living_room", "reading-lamp"),
      homeEntity("light.ceiling", "kitchen", "ceiling"),
      homeEntity("switch.hall_plug", "living_room", "hall-plug"),
      homeEntity("sensor.hall_plug_power", "living_room", "hall-plug"),
    ],
    entities: {
      "light.reading_lamp": { state: "off", attributes: { friendly_name: "Reading lamp", supported_color_modes: ["brightness"] }, changed: 1700000000 },
      "light.ceiling": { state: "on", attributes: { friendly_name: "Ceiling", supported_color_modes: ["onoff"] }, changed: 1700000000 },
      "switch.hall_plug": { state: "off", attributes: { friendly_name: "Hall plug" }, changed: 1700000000 },
      "sensor.hall_plug_power": { state: "12", attributes: { friendly_name: "Hall plug power", unit_of_measurement: "W", device_class: "power" }, changed: 1700000000 },
    },
  });
  // As if somebody had set them in Admin before F1 was stopped.
  await saveConfiguration(dataFolder, "home-assistant/connection", { address: homeAssistant.address, token: homeAssistant.token });
  if (teamSpeak) await saveConfiguration(dataFolder, "teamspeak/connection", { address: "127.0.0.1", queryPort: teamSpeak.port, queryName: "made-up", queryPassword: "made-up" });
  if (agentsPort !== undefined) await saveConfiguration(dataFolder, "agents/agents", { port: agentsPort });
  const isLeftOut: Record<string, boolean> = { teamspeak: !teamSpeak, agents: agentsPort === undefined };
  const all = [...pluginsOf(home1).filter(({ name }) => !isLeftOut[name]), ...plugins];
  // Next to the one of `bun run dev`, which a developer may have running. The page needs a port of its own for the same reason.
  const preparedFolder = `${import.meta.dir}/../../../framework/main-frame/node_modules/.vite-browser-test`;
  const uiFolder = plugins.length > 0 ? `${folder}/plugins` : undefined;
  async function start(port: number) {
    if (isDevelopment) return startForDevelopment({ app, port, dataFolder, plugins: all, preparedFolder, pagePort: 0 });
    return startServer({ port, dataFolder, updates: updates?.(), times: { lookEvery: 100, connectWithin: 600_000 }, ...(await finishFiles(app, all, uiFolder)) });
  }
  let server: Server = await start(0);
  const { address, hubUrl } = server;
  const pages: Page[] = [];
  let browser: Browser;
  try {
    browser = await startBrowser(folder);
  } catch (error) {
    await server.stop();
    await homeAssistant.stop();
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
    homeAssistant,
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
    async connectAdministrator(name = "test-administrator") {
      const client = await connect({ url: hubUrl, name, secret: "made-up", onWaiting: async (_, enter) => enter(await newCode()) });
      // The plugins have programs of their own, which can start later than this. These are the objects that tests call.
      for (const id of ["flow/engine", "dashboard/dashboards"]) while ((await client.get(`${id}:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
      return client;
    },
    async restart(whileAway) {
      await server.stop();
      await whileAway?.();
      server = await start(Number(new URL(hubUrl).port));
    },
    async stop() {
      await browser.close();
      await server.stop();
      await homeAssistant.stop();
      if (givenFolder === undefined) await removeFolder(folder);
      const problems = pages.flatMap((page) => page.problems);
      if (problems.length > 0) throw new Error(`The console of a page is not empty:\n${problems.join("\n")}`);
    },
  };
}

/** Saves the settings of a plugin in the data folder. The object itself is not saved, and the plugin announces it when it starts. */
async function saveConfiguration(dataFolder: string, id: string, config: Record<string, string | number>) {
  const coreDb = openCoreDb(dataFolder);
  await coreDb.set({ id, data: { type: ["plugin-configuration@1"] }, from: id.slice(0, id.indexOf("/")) });
  await coreDb.configure({ id, data: config });
  await coreDb.close();
}

/** A device of the made-up Home Assistant, in the room with the given area. */
function homeDevice(id: string, name: string, areaId: string) {
  return { id, name, name_by_user: null, area_id: areaId, disabled_by: null, identifiers: [] };
}

/** An entity of the made-up Home Assistant, in the area and on the device given. */
function homeEntity(entityId: string, areaId: string, deviceId: string) {
  return { entity_id: entityId, area_id: areaId, device_id: deviceId, platform: "test", entity_category: null };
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
