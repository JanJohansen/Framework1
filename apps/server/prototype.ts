// PROTOTYPE. All of F1 with a made-up Home Assistant and empty data. Every browser on this computer is let in without approval.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startFakeHomeAssistant } from "@f1/home-assistant/fake-home-assistant";
import { finishFiles } from "./src/finished-files.ts";
import { installedPlugins } from "./src/installed-plugins.ts";
import { startServer } from "./src/server.ts";

export async function startPrototype(port: number) {
  const homeAssistant = startFakeHomeAssistant({
    areas: [{ area_id: "living_room", name: "Living room" }],
    registry: [{ entity_id: "light.reading_lamp", area_id: "living_room" }],
    entities: { "light.reading_lamp": { state: "on", attributes: { friendly_name: "Reading lamp", supported_color_modes: ["brightness"] }, changed: 1700000000 } },
  });
  process.env.HOME_ASSISTANT_ADDRESS = homeAssistant.address;
  process.env.HOME_ASSISTANT_TOKEN = homeAssistant.token;
  const server = await startServer({ port, dataFolder: await mkdtemp(`${tmpdir()}/f1-prototype-`), isPrototype: true, ...(await finishFiles(installedPlugins)) });
  return { address: server.address, stop: async () => { await server.stop(); await homeAssistant.stop(); } };
}

if (import.meta.main) console.log(`PROTOTYPE. Open ${(await startPrototype(Number(process.env.PORT ?? 4190))).address}/?variant=A#/explorer`);
