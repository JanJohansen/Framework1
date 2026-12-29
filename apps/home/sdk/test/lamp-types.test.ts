import { expect, test } from "bun:test";
import { startTestHub } from "@f1/test-hub";
import { colorLight, colorTemperatureLight, dimmableLight, light, switchable } from "@home/sdk";

test("the shared types for lamps have the ports from the design", async () => {
  const hub = await startTestHub();
  const plugin = await hub.connect("acme");
  const browser = await hub.connect("browser-1");
  const errors: string[] = [];
  plugin.onError(({ message }) => errors.push(message));
  plugin.announce("lamp-3", {
    type: [colorLight, colorTemperatureLight, dimmableLight, light, switchable],
    outputs: {
      on: { value: true },
      brightness: { value: 50 },
      colorTemperature: { value: 2700 },
      color: { value: { red: 255, green: 200, blue: 0 } },
    },
  });
  // The answer comes when the announcement has been handled.
  await plugin.get("acme/lamp-3");
  expect(errors).toEqual([]);

  const portsOf = async (name: string) => ((await browser.get(`type/${name}`)).definition ?? {}).outputs;
  expect(await portsOf("switchable@1")).toMatchObject({ on: { portType: "state", valueType: "boolean@1" } });
  expect(await portsOf("light@1")).toBeUndefined();
  expect(await portsOf("dimmable-light@1")).toMatchObject({ brightness: { valueType: { type: "number@1", min: 0, max: 100, unit: "%" } } });
  expect(await portsOf("color-temperature-light@1")).toMatchObject({ colorTemperature: { valueType: { type: "number@1", unit: "K" } } });
  expect(await portsOf("color-light@1")).toMatchObject({ color: { valueType: "rgb-color@1" } });
  const part = { type: "number@1", min: 0, max: 255 };
  expect(await browser.get("value-type/rgb-color@1:definition.valueType")).toMatchObject({
    type: "record@1",
    fields: { red: part, green: part, blue: part },
  });
  await hub.stop();
});
