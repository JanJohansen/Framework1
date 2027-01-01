// @plugins admin, explorer, home-assistant
import { afterAll, beforeAll, expect, test } from "bun:test";
import { findTooSmall, findUnreadable, type Page } from "@f1/browser-test";
import type { Client } from "@f1/sdk";
import { startFakeHomeAssistant, type FakeHomeAssistant } from "@home/home-assistant/fake-home-assistant";
import { startTestHome, waitForEntries, type TestHome } from "./home.ts";

// An administrator adds a second Home Assistant, such as that of a summer house.
let home: TestHome;
let summerHouse: FakeHomeAssistant;
let page: Page;
let administrator: Client;

beforeAll(async () => {
  summerHouse = startFakeHomeAssistant({
    devices: [
      { id: "boat-lamp", name: "Boat lamp", name_by_user: null, area_id: null, disabled_by: null, identifiers: [] },
      // Home Assistant can give two homes the same ID, and they are still two things.
      { id: "ceiling", name: "Ceiling by the sea", name_by_user: null, area_id: null, disabled_by: null, identifiers: [], via_device_id: "boat-lamp" },
    ],
    registry: ["boat-lamp", "ceiling"].map((id) => ({ entity_id: `light.${id.replace("-", "_")}`, area_id: null, device_id: id, platform: "test", entity_category: null })),
    entities: Object.fromEntries(["boat_lamp", "ceiling"].map((id) => [`light.${id}`, { state: "off", attributes: { friendly_name: id, supported_color_modes: ["onoff"] }, changed: 1700000000 }])),
  });
  home = await startTestHome();
  page = await home.openAsAdministrator();
  await waitForEntries(page, 6);
  administrator = await home.connectAdministrator();
  await page.click("nav a", "Admin");
});

afterAll(async () => {
  try {
    await home?.stop();
  } finally {
    await summerHouse?.stop();
  }
});

const second = "home-assistant-summer-house";
const until = async (address: string, isWanted: (value: any) => boolean) => {
  while (!isWanted(await administrator.get(address).catch(() => undefined))) await Bun.sleep(5);
};

test("only a plugin that can have several offers another one, whose ID follows the name", async () => {
  await page.waitFor('[aria-label="Add another Home Assistant"]');
  expect(await page.evaluate(`document.querySelectorAll('[aria-label^="Add another"]').length`)).toBe(1);
  await page.click('[aria-label="Add another Home Assistant"]');
  await page.resize(390, 844);
  expect(await findTooSmall(page)).toEqual([]);
  expect(await findUnreadable(page)).toEqual([]);
  await page.resize(1400, 950);
  await page.type("dialog label input", "Summer house");
  await page.waitFor("dialog code", `${second}/`);
  await page.click("dialog button.primary", "Add");
  await page.waitUntilGone("dialog");
  await page.waitFor("tbody tr", `Another Home Assistant, ${second}`);
});

test("it has a configuration of its own, and its lamps are there beside those of the first one", async () => {
  await page.waitFor("tbody tr", "The address and the token of Home Assistant are missing");
  await page.click("tbody button", "Configuration of Summer house");
  await page.type('dialog input[aria-label="Address"]', summerHouse.address);
  await page.type('dialog input[aria-label="Token"]', summerHouse.token);
  await page.click("dialog button", "Save configuration");
  await until(`${second}/device/boat-lamp:name`, (name) => name === "Boat lamp");
  await page.press("Escape");
  await page.waitFor('.health[aria-label="Summer house: no problems"]');
  expect(await administrator.get("home-assistant/device/ceiling:name")).toBe("Ceiling");
  expect(await administrator.get(`${second}/device/ceiling:name` as string)).toBe("Ceiling by the sea");
  // What leads to another device leads to one of the same home.
  expect(await administrator.get(`${second}/device/ceiling:tags` as string)).toMatchObject({ "connected-via": [`${second}/device/boat-lamp`] });
});

test("one is switched off without the other, and the second is removed", async () => {
  await page.click("main [role=switch]", "Home Assistant is enabled");
  await until("plugin/home-assistant:outputs.disabled.value", (isDisabled) => isDisabled === true);
  await administrator.patch(`${second}/device/ceiling` as string, { inputs: { on: { value: true } } } as never);
  await until(`${second}/device/ceiling:outputs.on.value`, (isOn) => isOn === true);
  expect(home.homeAssistant.calls).toEqual([]);
  await page.click("main [role=switch]", "Home Assistant is enabled");
  await page.click('[aria-label="Remove Summer house"]');
  await page.waitFor("dialog", "the other instances of Home Assistant go on");
  await page.click("dialog button.danger", "Remove");
  await page.waitUntilGone("tbody tr", "Summer house");
  await page.waitFor("tbody tr", "Home Assistant");
});
