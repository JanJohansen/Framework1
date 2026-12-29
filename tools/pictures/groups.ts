import { waitForEntries } from "../../apps/server/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

/** Dashboards with groups and links: one that takes the whole width, one with cards beside it, while they are edited, in light colours, on a tablet and on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const make = async (name: string, cards: object[]) => (await owner.call("dashboard/dashboards:calls.create", { name, layout: { screen: "computer", columns: 48, cards } })) as string;
  const card = (key: string, [x, y, width, height]: [number, number, number, number], more: object) => ({ key, x, y, width, height, ...more });
  const group = (find: object, each: object = {}, more: object = {}) => ({ type: "group", find, each: { width: 12, height: 12, ...each }, ...more });
  const value = { type: "value", object: "home-assistant/device/garden_climate", output: "temperature" };
  const beside = await make("Beside each other", [
    card("lamps", [0, 0, 24, 12], group({ type: "light@1" }, { height: 6, ports: ["on"] })),
    card("doorbell", [24, 0, 12, 14], { type: "object", object: `${owner.name}/doorbell` }),
    ...[0, 1, 2, 3].map((index) => card(`value-${index}`, [index * 8, 14, 8, 8], value)),
    card("low", [0, 22, 48, 4], { type: "heading", text: "Kitchen" }),
    card("kitchen", [0, 26, 48, 6], group({ tags: { room: "Kitchen" } }, {}, { hidesName: true })),
  ]);
  const lamps = await make("Lamps", [
    card("home", [0, 0, 10, 4], { type: "page-link", to: `#/${beside}`, name: "Back to the start" }),
    card("web", [10, 0, 14, 4], { type: "page-link", to: "https://example.com/weather" }),
    card("small", [24, 0, 4, 3], { type: "page-link", to: `#/${beside}`, name: "Go" }),
    card("nowhere", [28, 0, 10, 4], { type: "page-link" }),
    card("lamps", [0, 4, 48, 6], group({ type: "light@1" }, {}, { headings: "room" })),
    card("below", [0, 10, 48, 4], { type: "heading", text: "Below the lamps" }),
    card("warm", [0, 14, 8, 8], value),
    card("none", [0, 22, 48, 6], group({ tags: { room: "Nowhere" } })),
  ]);
  const show = async (board: string) => {
    await page.goTo(`${home.address}/#/${board}`);
    await page.reload();
    await page.waitFor(".item .name");
    await Bun.sleep(700);
  };

  // A page that has just come opens its first entry, which would replace an address that is given before that.
  await waitForEntries(page, 6);
  await page.resize(1400, 950);
  await show(lamps);
  await takePicture("groups");
  await page.click(".toolbar button", "Edit");
  await page.click('[data-card="lamps"]');
  await takePicture("groups-editing");
  await page.click('[data-card="web"]');
  await takePicture("groups-editing-link");
  await page.click(".toolbar button", "Cancel");
  await show(beside);
  await takePicture("groups-beside");
  await page.click(".colours button");
  await page.click("label", "Light");
  await page.press("Escape");
  await show(lamps);
  await takePicture("groups-light");
  await page.resize(800, 1000);
  await takePicture("groups-tablet");
  await page.resize(390, 844);
  await page.waitFor(".stacked");
  await takePicture("groups-phone");
}
