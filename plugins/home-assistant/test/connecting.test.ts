import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { startTestHub, type TestHub } from "@f1/test-hub";
import { connectToHomeAssistant } from "../src/plugin-server/home-assistant-connection.ts";
import { startPluginServer } from "../src/plugin-server/plugin-server.ts";
import { readSettings } from "../src/plugin-server/settings.ts";
import { startFakeHomeAssistant, type FakeHomeAssistant } from "./fake-home-assistant.ts";
import { waitUntil } from "./wait-until.ts";

let home: FakeHomeAssistant;
let hub: TestHub;

beforeEach(async () => {
  home = startFakeHomeAssistant({ entities: { "light.reading_lamp": { state: "on", attributes: { friendly_name: "Lamp" }, changed: 1700000000 } } });
  hub = await startTestHub();
});

afterEach(async () => {
  await home.stop();
  await hub.stop();
});

async function messageOf(failing: Promise<unknown>): Promise<string> {
  return failing.then(
    () => "It did not fail",
    (error: Error) => error.message,
  );
}

test("the address and the token come from the environment, and the plugin says which of them is missing", () => {
  const address = "http://homeassistant.local:8123";
  expect(readSettings({ HOME_ASSISTANT_ADDRESS: address, HOME_ASSISTANT_TOKEN: "secret" })).toEqual({ address, token: "secret" });
  expect(() => readSettings({ HOME_ASSISTANT_TOKEN: "secret" })).toThrow(/^HOME_ASSISTANT_ADDRESS is missing/);
  expect(() => readSettings({ HOME_ASSISTANT_ADDRESS: address, HOME_ASSISTANT_TOKEN: "" })).toThrow(/^HOME_ASSISTANT_TOKEN is missing/);
  expect(() => readSettings({})).toThrow(/^HOME_ASSISTANT_ADDRESS and HOME_ASSISTANT_TOKEN are missing/);
});

test("a command that does more than read is refused, and never sent", async () => {
  const connection = await connectToHomeAssistant({ ...home, onEnd: () => {} });
  const writing = ["call_service", "config/entity_registry/update", "config/device_registry/remove_config_entry", "fire_event", "auth/long_lived_access_token"];
  for (const command of writing) expect(await messageOf(connection.command(command))).toContain("only reads");
  await connection.command("config/area_registry/list");
  expect(home.received).toEqual(["auth", "config/area_registry/list"]);
  connection.close();
});

test("the plugin says what is wrong when it cannot connect", async () => {
  const f1 = await hub.connect("home-assistant");
  expect(await messageOf(startPluginServer({ f1, address: home.address, token: "wrong" }))).toContain("HOME_ASSISTANT_TOKEN");
  expect(await messageOf(startPluginServer({ f1, address: "homeassistant", token: "secret" }))).toContain("HOME_ASSISTANT_ADDRESS");
  const stopped = startFakeHomeAssistant({ entities: {} });
  await stopped.stop();
  const { host } = new URL(stopped.address);
  expect(await messageOf(startPluginServer({ f1, address: stopped.address, token: "secret" }))).toBe(`No answer from ${host}`);
});

test("the plugin tells when the connection has ended", async () => {
  const f1 = await hub.connect("home-assistant");
  const reasons: string[] = [];
  await startPluginServer({ f1, ...home, onEnd: (reason) => reasons.push(reason) });
  home.disconnect();
  await waitUntil(() => reasons.length > 0);
  expect(reasons).toEqual(["The connection to Home Assistant has ended"]);
});

test("the token never appears in a log, an object or an error", async () => {
  const written: unknown[] = [];
  const consoles = (["log", "info", "warn", "error", "debug"] as const).map((method) => {
    return spyOn(console, method).mockImplementation((...texts: unknown[]) => void written.push(texts.map(String)));
  });
  const { token, address } = home;
  const f1 = await hub.connect("home-assistant");
  const errors = [
    // The fake repeats the token in its refusal, which a real one could do too.
    await messageOf(startPluginServer({ f1, address, token: `${token}-wrong` })),
    // A token that has been pasted in the wrong place.
    await messageOf(startPluginServer({ f1, address: token, token })),
    await messageOf(startPluginServer({ f1, address: `${address}/?token=${token}`, token: "wrong" })),
  ];

  const ended: string[] = [];
  const plugin = await startPluginServer({ f1, address, token, onEnd: (reason) => ended.push(reason) });
  await f1.get("nobody/nothing").catch(() => {});
  const objects = await f1.get({ online: true });
  const whole = await Promise.all(Object.keys(objects).map((id) => f1.get(id)));
  expect(whole.length).toBeGreaterThan(0);

  home.failWith(`Something about ${token}`);
  errors.push(await messageOf(startPluginServer({ f1, address, token })));
  expect(errors.at(-1)).toContain("Something about");
  home.disconnect();
  await waitUntil(() => ended.length > 0);
  plugin.stop();
  for (const spy of consoles) spy.mockRestore();
  expect(JSON.stringify([written, errors, whole, ended])).not.toContain(token);
});
