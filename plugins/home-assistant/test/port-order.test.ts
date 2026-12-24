import { afterEach, expect, test } from "bun:test";
import type { LiveObject } from "@f1/sdk";
import { portName } from "../src/plugin-server/entity-ports.ts";
import { deviceIdFor, runPlugin, withDeviceForEachEntity, type RunningPlugin } from "./running-plugin.ts";

let running: RunningPlugin;
afterEach(() => running.stop());

test("the ports of a device are in order of importance, with its availability last", async () => {
  const changed = 1700000000;
  running = await runPlugin(
    withDeviceForEachEntity({
      entities: { "light.reading_lamp": { state: "on", attributes: { supported_color_modes: ["brightness"], brightness: 128 }, changed } },
    }),
  );
  const device = (await running.browser.get(`home-assistant/device/${deviceIdFor("light.reading_lamp")}`)) as LiveObject;
  expect(Object.keys(device.definition?.outputs ?? {})).toEqual([portName("light.reading_lamp", "on"), portName("light.reading_lamp", "brightness"), "available"]);
});
