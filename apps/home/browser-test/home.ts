import type { UpdateSource } from "@f1/core";
import { saveConfiguration, startTestApp, type Page, type TestApp } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { pluginsOf, type App, type MadeUpDisk, type PluginPackage, type Supervisor } from "@f1/server";
import { withMadeUpModels } from "@f1/speech/with-made-up-models";
import type { FakeTeamSpeak } from "@home/teamspeak/fake-teamspeak";
import { startFakeHomeAssistant, type FakeHomeAssistant } from "@home/home-assistant/fake-home-assistant";
import home1 from "../src/app.ts";

export { openTab, settle, waitForEntries } from "@f1/browser-test";

/** All of Home 1 as it is in daily use, with a made-up Home Assistant. Nothing reaches the real ones. */
export interface TestHome extends TestApp {
  readonly homeAssistant: FakeHomeAssistant;
  /** A client without a page that is an administrator, when flows and dashboards can be called, for what a test needs done from somewhere else. */
  connectAdministrator(name?: string): Promise<Client>;
}

export interface TestHomeOptions {
  /** In addition to the usual ones. */
  plugins?: readonly PluginPackage[];
  /** Whether the plugin template is there, as with `--template`. */
  withTemplate?: boolean;
  /** A made-up TeamSpeak server that accepts the login `made-up`. Without it, F1 does not have the TeamSpeak plugin. */
  teamSpeak?: FakeTeamSpeak;
  /** The port where agents connect. Without it, F1 does not have the plugin MCP, since each home needs a port of its own. */
  mcpPort?: number;
  /** Whether F1 has the plugins Audio and Speech, with made-up models. */
  withSpeech?: boolean;
  /** The address of a made-up model. F1 then has the plugins for agents, with the simple harness. */
  withAgents?: string;
  /** Whether F1 has the plugin Video, which makes a browser a camera. */
  withVideo?: boolean;
  /** Serves the page with Vite, as `bun run dev` does, instead of the finished one. */
  isDevelopment?: boolean;
  /** What Home 1 has in this test, such as another look. */
  app?: Partial<App>;
  /** Asked each time F1 starts. Without it, F1 tells nobody about new versions. */
  updates?: () => UpdateSource;
  /** Keeps the log. Without it, F1 has none. */
  supervisor?: Pick<Supervisor, "log" | "write">;
  /** A disk that is full when the test says so. */
  disk?: MadeUpDisk;
}

export async function startTestHome({ teamSpeak, mcpPort, withTemplate = false, withSpeech = false, withVideo = false, withAgents, plugins = [], isDevelopment = false, app: changes, updates, supervisor, disk }: TestHomeOptions = {}): Promise<TestHome> {
  // As if an administrator had added them.
  const withAdded: App = withAgents === undefined ? home1 : { ...home1, approvedPlugins: [...home1.approvedPlugins!, "orchestrator", "model-providers", "simple-harness"] };
  const app: App = { ...withAdded, ...changes };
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
  const isLeftOut: Record<string, boolean> = { teamspeak: !teamSpeak, mcp: mcpPort === undefined, audio: !withSpeech, speech: !withSpeech, video: !withVideo };
  const all = [...pluginsOf(withAdded, { withTemplate }).filter(({ name }) => !isLeftOut[name]).map(withMadeUpModels), ...plugins];
  const started = await startTestApp({
    app,
    plugins: all,
    hasOwnUiFolder: plugins.length > 0,
    isDevelopment,
    updates,
    supervisor,
    disk,
    // As if somebody had set them in Admin before F1 was stopped.
    async prepare(dataFolder) {
      await saveConfiguration(dataFolder, "home-assistant/connection", { address: homeAssistant.address, token: homeAssistant.token });
      if (teamSpeak) await saveConfiguration(dataFolder, "teamspeak/connection", { address: "127.0.0.1", queryPort: teamSpeak.port, queryName: "made-up", queryPassword: "made-up" });
      // The usual address would lead to what really runs on this computer.
      if (withAgents !== undefined) await saveConfiguration(dataFolder, "simple-harness/models", { address: withAgents });
      if (mcpPort !== undefined) await saveConfiguration(dataFolder, "mcp/agents", { port: mcpPort });
    },
  }).catch(async (error) => {
    await homeAssistant.stop();
    throw error;
  });
  return {
    ...started,
    homeAssistant,
    async connectAdministrator(name) {
      const client = await started.connectAdministrator(name);
      // The plugins have programs of their own, which can start later than this. These are the objects that tests call.
      for (const id of ["flow/engine", "dashboard/dashboards"]) while ((await client.get(`${id}:online` as string).catch(() => false)) !== true) await Bun.sleep(5);
      return client;
    },
    async stop() {
      try {
        await started.stop();
      } finally {
        await homeAssistant.stop();
      }
    },
  };
}

/** Opens the page as somebody with this role, such as `role/developer`. It has chosen its first view. */
export async function openAs(home: TestHome, administrator: Client, role: string): Promise<Page> {
  const page = await home.openPage();
  await page.waitFor("h1", "Waiting for approval");
  await administrator.call(`client/${await page.evaluate(`localStorage.getItem("f1.name")`)}:calls.approve`, { role });
  await page.waitUntil("its first entry", `location.hash !== ""`);
  return page;
}

/** Makes a role that may open the pages of these plugins, and may only read everything else. Returns its ID. */
export async function addReader(administrator: Client, ...plugins: string[]): Promise<string> {
  const role = (await administrator.call("f1/roles:calls.add", { name: "Reader" })) as string;
  await administrator.call(`${role}:calls.change` as string, { baseLevel: "read", objectRules: plugins.map((name) => ({ object: `plugin/${name}`, level: "use" })) });
  return role;
}

/** Chooses a value in the row of filters in a part of the page, such as a room in `aside.left`, or leaves it when it is chosen. One that is behind "More filters" is taken out first. */
export async function chooseFilter(page: Page, place: string, title: string, value: string): Promise<void> {
  await openFilter(page, place, title);
  await page.click(`${chipOf(place, title)} .menu label`, value);
  await page.press("Escape");
}

/** Opens the menu of a filter, and returns its values, each with how many it would give where the list says so, as "Kitchen 2". */
export async function openFilter(page: Page, place: string, title: string): Promise<string[]> {
  await page.waitFor(`${place} .filter-chips`);
  if (!(await page.evaluate(`document.querySelector(${JSON.stringify(chipOf(place, title))}) !== null`))) await page.click(`${place} .filter-chips .more`, "More filters");
  await page.click(`${chipOf(place, title)} .open`);
  await page.waitFor(`${chipOf(place, title)} .menu label`);
  return page.evaluate(`[...document.querySelectorAll(${JSON.stringify(`${chipOf(place, title)} .menu label`)})].map((value) => [".label", ".count"].map((part) => value.querySelector(part)?.textContent.trim()).filter(Boolean).join(" "))`);
}
const chipOf = (place: string, title: string) => `${place} .chip[data-filter="${title}"]`;

/** A device of the made-up Home Assistant, in the room with the given area. */
function homeDevice(id: string, name: string, areaId: string) {
  return { id, name, name_by_user: null, area_id: areaId, disabled_by: null, identifiers: [] };
}

/** An entity of the made-up Home Assistant, in the area and on the device given. */
function homeEntity(entityId: string, areaId: string, deviceId: string) {
  return { entity_id: entityId, area_id: areaId, device_id: deviceId, platform: "test", entity_category: null };
}
