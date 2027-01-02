import { defineType } from "../../framework/sdk/src/index.ts";
import { openAs, startTestHome, type TestHome } from "../../apps/home/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = () => startTestHome();

/** Roles: the list and the editor in Admin, the clients with their roles, access in the Explorer, and a dashboard as a guest sees it. Also on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  owner.announce("siren", {
    name: "Siren",
    type: [defineType({ name: "made-up.siren@1", outputs: {} })],
    tags: { protected: ["yes"], room: ["Hall"] },
    definition: {
      inputs: { volume: { portType: "state", valueType: { type: "number@1", min: 0, max: 10 }, name: "Volume" } },
      outputs: { volume: { portType: "state", valueType: { type: "number@1", min: 0, max: 10 }, name: "Volume" } },
      calls: { sound: { name: "Sound" } },
    },
    outputs: { volume: { value: 7 } },
    onInput: { volume() {} },
    onCall: { sound() {} },
  } as never);
  const role = (await owner.call("f1/roles:calls.add", { name: "Hall tablet", copyOf: "role/guest" } as never)) as string;
  await owner.call(`${role}:calls.change` as never, { baseLevel: "read", tagRules: [{ tag: "protected", level: "read" }, { tag: "room", value: "Hall", level: "use" }] } as never);
  const card = (key: string, x: number, object: string) => ({ key, x, y: 0, width: 14, height: 10, type: "object", object });
  const cards = [card("c1", 0, `${owner.name}/siren`), card("c2", 14, "home-assistant/device/reading-lamp")];
  const board = (await owner.call("dashboard/dashboards:calls.create", { name: "Hall", layout: { screen: "computer", columns: 48, cards } } as never)) as string;
  const guest = await openAs(home as TestHome, owner, role);
  const waiting = await (home as TestHome).openPage();
  await waiting.waitFor("h1", "Waiting for approval");

  const show = async (on: typeof page, path: string, selector: string, name: string) => {
    await on.goTo(`${home.address}/#/${path}`);
    await on.reload();
    await on.waitFor(selector);
    await on.standStill();
    await takePicture(name, on);
  };
  for (const [size, width, height] of [["computer", 1400, 950], ["phone", 390, 844]] as const) {
    await page.resize(width, height);
    await guest.resize(width, height);
    await show(page, "admin/roles/guest", "select[aria-label='Base level']", `roles-editor-${size}`);
    await show(page, `admin/roles/${role.slice("role/".length)}`, "select[aria-label='Base level']", `roles-own-${size}`);
    await show(page, "admin", "[aria-label=Clients] tbody tr", `roles-clients-${size}`);
    await show(page, `explorer/${owner.name}/siren`, ".object [role=tab]", `roles-explorer-control-${size}`);
    await page.click(".object [role=tab]", "About");
    await page.waitFor("section[aria-label='Access by role']");
    await takePicture(`roles-explorer-${size}`);
    await show(guest, board, "[data-card=c1] .read-only", `roles-guest-${size}`);
    await show(guest, "history", "main .nothing", `roles-refused-${size}`);
  }
}
