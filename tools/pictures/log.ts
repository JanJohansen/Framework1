import { startTestHome } from "../../apps/home/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

const line = (place: number, text: string, source = "f1/app", isError = false) => ({ ts: Date.UTC(2027, 0, 1, 12, 5, place), source, isError, text });
const lines = [
  ...Array.from({ length: 30 }, (_, place) => line(place, `Home 1 has done thing number ${place + 1}`)),
  line(40, "error: The lamp does not answer\n    at switchOn (plugins/lamp/src/index.ts:20:11)", "plugin/flow", true),
  line(41, "downloading", "f1/update"),
  line(42, "latest: Pulling from janjohansen/framework1", "f1/update"),
  line(44, "Status: Downloaded newer image for ghcr.io/janjohansen/framework1, which is a line that is too long for a phone and for a narrow window", "f1/update"),
  line(45, "starting", "f1/update"),
  line(46, "Home 1 is stopping"),
  line(50, "started", "f1/update"),
  line(52, "Home 1 is running. Open http://localhost:4100"),
];
const commit = "a".repeat(40);

/** With a made-up supervisor, and a new version that is waiting. */
export const startApp = () =>
  startTestHome({
    supervisor: { write() {}, log: { latest: () => lines, onLines: () => () => {} } },
    updates: () => ({
      running: commit,
      release: "2027-01-01.1",
      versions: { current: async () => "b".repeat(40), newsSince: async () => ["The log of F1"], hasUnfinished: async () => false, onChange: () => () => {} },
      prepare: async () => {},
      restart() {},
    }),
  });

/** The log of F1 in Admin: on a computer, scrolled up, on a phone, and the card about a new version that leads to it. */
export default async function followSteps({ page, home, takePicture }: PictureTools): Promise<void> {
  await page.resize(1300, 700);
  await page.goTo(`${home.address}/#/admin/version`);
  await page.waitFor("main .log button");
  await page.standStill();
  await takePicture("log-new-version");
  await page.click("main .log button");
  await page.waitFor("main [role=log] .line", "is running");
  await page.standStill();
  await takePicture("log");
  await page.turnWheel("main [role=log]", -200);
  await page.waitFor("main .to-end");
  await page.standStill();
  await takePicture("log-scrolled-up");
  await page.resize(390, 760);
  await page.standStill();
  await takePicture("log-phone");
}
