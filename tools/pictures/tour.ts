import { rm } from "node:fs/promises";
import { startTestHome, waitForEntries, type TestHome } from "../../apps/home/browser-test/home.ts";
import { writePlugin } from "../../framework/server/testing/index.ts";
import { fillHome } from "../made-up-home.ts";
import type { PictureTools } from "../pictures.ts";

/** In this repo, so that the plugin can use the SDK. Git ignores it. */
const folder = `${import.meta.dir}/../../apps/home/dist/tour-${crypto.randomUUID()}`;

/** Home 1 with a plugin that fails, so that one sees how that looks. */
export async function startApp() {
  return startTestHome({ plugins: [await writePlugin(folder, "broken", { "View.vue": "<template><p><b></p></template>\n" })] });
}

/**
 * Every page as a user finds it, with something that fails and somebody who waits, on a computer and on a phone. `bun run pictures tour admin phone` takes only those with one of
 * the words in their names.
 */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const wanted = process.argv.slice(3);
  try {
    await waitForEntries(page, 6);
    await fillHome(home as TestHome, owner);
    const flow = (await owner.call("flow/engine:calls.create", { name: "Warm water" })) as string;
    const nodes = [
      { id: "lamp", x: 0, y: 0, object: "home-assistant/device/lamp" },
      { id: "graph", x: 380, y: 0, type: "flow.graph@1", settings: { seconds: "86400" }, name: "Warmth" },
      { id: "slider", x: 0, y: 420, type: "flow.slider@1", settings: { unit: "°C" }, name: "Wanted" },
      { id: "button", x: 380, y: 330, type: "flow.button@2", settings: {}, name: "Boost" },
    ];
    await owner.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes, links: [] } });
    await owner.call(`${flow}:calls.deploy`, {});
    const waiting = await (home as TestHome).openPage();
    await waiting.waitFor("h1", "Waiting for approval");
    if (wanted.length === 0 || wanted.includes("waiting")) await waiting.savePicture(`${import.meta.dir}/../../../Framework1.tests/pictures/tour-waiting.png`);

    const show = async (path: string, name: string) => {
      if (wanted.length > 0 && !wanted.some((word) => name.includes(word))) return;
      await page.goTo(`${home.address}/#/${path}`);
      await page.reload();
      await waitForEntries(page, 6);
      await page.standStill();
      await Bun.sleep(900);
      await takePicture(`tour-${name}`);
    };
    await page.resize(1400, 950);
    for (const [path, name] of [
      ["dashboard", "dashboard-none"],
      ["explorer", "explorer"],
      ["explorer/home-assistant/device/lamp", "explorer-lamp"],
      [`explorer/${owner.name}/doorbell`, "explorer-doorbell"],
      ["explorer/programs", "programs"],
      ["explorer/architecture", "architecture"],
      ["flow", "flows"],
      [flow, "flow"],
      [`${flow}:selected=lamp`, "flow-selected"],
      ["history", "history"],
      ["history/browse", "history-browse"],
      ["history/recording", "history-recording"],
      ["notifications", "notifications"],
      ["notifications/log", "notification-log"],
      ["notifications/sources", "notification-sources"],
      ["admin", "admin"],
      ["admin/backup", "admin-backup"],
      ["admin/version", "admin-version"],
    ] as const) await show(path, name);
    await page.resize(390, 844);
    await show("explorer/home-assistant/device/lamp", "phone-lamp");
    await show("explorer", "phone-explorer");
    await show("history", "phone-history");
    await show("notifications", "phone-notifications");
    await show("admin", "phone-admin");
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
}
