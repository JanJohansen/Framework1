import { expect, test } from "bun:test";
import { classify } from "./classify";
import { ReadOnlyConnection } from "./read-only-connection";
import { startFakeServer } from "./fake-server";

test.each([
  ["light.a", "on", {}, "boolean@1", true],
  ["sensor.a", "21.5", { unit_of_measurement: "°C" }, "number@1", true],
  ["sensor.a", "21.5", { device_class: "temperature" }, "number@1", true],
  ["sensor.a", "broken", { state_class: "measurement" }, "number@1", false],
  ["sensor.a", "unavailable", { state_class: "measurement" }, "number@1", true],
  ["sensor.a", "2026-12-23T10:00:00+00:00", { device_class: "timestamp" }, "date-time@1", true],
  ["sensor.a", "idle", { device_class: "enum", options: ["idle", "busy"] }, "enum@1", true],
  ["sensor.a", "hello", {}, "string@1", true],
  ["weather.a", "sunny", {}, "string@1", true],
  ["update.a", "off", {}, "boolean@1", true],
  ["notify.a", "2026-12-23T10:00:00+00:00", {}, "date-time@1", true],
  ["time.a", "07:30:00", {}, "time@1", true],
])("%s with %s", (entityId, state, attributes, valueType, fits) => {
  expect(classify(entityId, state, attributes)).toEqual({ valueType, fits });
});

test("a command that is not on the list is never sent", async () => {
  const server = startFakeServer(0);
  const connection = await ReadOnlyConnection.open(`http://localhost:${server.port}`, "made-up");
  expect(() => connection.command("call_service", { domain: "light", service: "turn_on" })).toThrow("not a read command");
  connection.close();
  server.stop(true);
});
