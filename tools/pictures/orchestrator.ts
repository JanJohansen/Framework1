import { startTestApp } from "../../framework/browser-test/src/index.ts";
import orchestrator from "../../apps/orchestrator/src/app.ts";
import type { PictureTools } from "../pictures.ts";

export const startApp = () => startTestApp({ app: orchestrator });

/** The parts of Agents 1, also in light colours and on a phone. */
export default async function followSteps({ page, takePicture }: PictureTools): Promise<void> {
  await page.resize(1400, 900);
  await page.waitFor("main h2", "Overview");
  await takePicture("agents-overview");
  await page.click(".colours button");
  await page.click("label", "Light");
  await page.press("Escape");
  await takePicture("agents-light");
  await page.resize(390, 844);
  await takePicture("agents-phone");
}
