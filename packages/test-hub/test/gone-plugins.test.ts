import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { defineType, defineValueType, type Client } from "@f1/sdk";
import { startTestHub, type TestHub, type TestHubOptions } from "@f1/test-hub";
import { expectError, settle } from "./helpers.ts";

/** F1 is started several times with the same saved data, each time with the plugins that are then installed. */
let folder: string;
let hub: TestHub;

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-gone-plugins-`);
});

afterEach(async () => {
  await hub.stop();
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

async function start(options: TestHubOptions): Promise<Client> {
  hub = await startTestHub({ file: `${folder}/saved.sqlite`, ...options });
  return hub.connect("browser-1");
}

const degrees = defineValueType({ name: "hue.degrees@1", valueType: { type: "number@1", unit: "°C" } });
const bridge = defineType({ name: "hue.bridge@1", outputs: { inside: { portType: "state", valueType: degrees } } });
const lamp = defineType({ name: "hue.lamp@1" });

/** The IDs of all objects that F1 has of this type. */
const idsOf = async (browser: Client, type: string) => Object.keys(await browser.get({ type })).sort();

test("a plugin that is not installed any more has no object when F1 is started, and the others keep theirs", async () => {
  await start({ plugins: ["hue", "sonos"] });
  await hub.stop();
  const browser = await start({ plugins: ["sonos"] });
  expect(await idsOf(browser, "plugin@1")).toEqual(["plugin/sonos"]);
});

test("what an administrator has set for the plugin is there again if it is installed again", async () => {
  const secured = { approveAll: false, pluginSecret: "made-up" };
  const administrator = async () => {
    const code = await hub.createAdministratorCode();
    return hub.connect("browser-2", { secret: "browser-2", onWaiting: (_, enter) => void enter(code) });
  };
  hub = await startTestHub({ file: `${folder}/saved.sqlite`, plugins: ["hue"], ...secured });
  await (await administrator()).patch("plugin/hue", { userTags: { room: ["attic"] }, config: { address: "10.0.0.5" } });
  await hub.stop();
  hub = await startTestHub({ file: `${folder}/saved.sqlite`, plugins: [], ...secured });
  await expectError((await administrator()).get("plugin/hue"), "not-found");
  await hub.stop();
  hub = await startTestHub({ file: `${folder}/saved.sqlite`, plugins: ["hue"], ...secured });
  expect(await (await administrator()).get("plugin/hue")).toMatchObject({ userTags: { room: ["attic"] }, config: { address: "10.0.0.5" } });
});

test("the types of a plugin that is not installed any more are gone, except those that something still uses", async () => {
  let browser = await start({ plugins: ["hue"] });
  let plugin = await hub.connect("hue");
  plugin.announce("bridge", { type: [bridge] });
  plugin.announce("lamp", { type: [lamp] });
  await settle(plugin);
  expect(await browser.get("type/hue.bridge@1")).toMatchObject({ persist: true });
  await hub.stop();

  // The plugin is only offline.
  browser = await start({ plugins: ["hue"] });
  expect(await idsOf(browser, "type@1")).toContain("type/hue.bridge@1");
  expect(await idsOf(browser, "value-type@1")).toEqual(["value-type/hue.degrees@1"]);
  await hub.stop();

  browser = await start({ plugins: [] });
  await expectError(browser.get("type/hue.bridge@1"), "not-found");
  await expectError(browser.get("type/hue.lamp@1"), "not-found");
  expect(await idsOf(browser, "value-type@1")).toEqual([]);
});

test("a type that the plugin does not use any more is gone some time after it has connected, and those that it uses stay", async () => {
  await start({ plugins: ["hue"] });
  let plugin = await hub.connect("hue");
  plugin.announce("bridge", { type: [bridge] });
  plugin.announce("lamp", { type: [lamp] });
  await settle(plugin);
  await hub.stop();

  const browser = await start({ plugins: ["hue"], times: { removedAfter: 20 } });
  await Bun.sleep(60);
  // Nothing happens as long as the plugin is not there.
  expect(await browser.get("type/hue.lamp@1")).toMatchObject({ persist: true });
  plugin = await hub.connect("hue");
  plugin.announce("bridge", { type: [bridge] });
  const old = browser.subscribe("type/hue.lamp@1");
  await old.ready;
  while (old.data !== undefined) await Bun.sleep(5);
  expect(await browser.get("type/hue.bridge@1")).toMatchObject({ persist: true });
  // The bridge uses it.
  expect(await browser.get("value-type/hue.degrees@1")).toMatchObject({ persist: true });
});
