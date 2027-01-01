import { startTestHome, waitForEntries, type TestHome } from "../../apps/home/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

/** The disk is full from the start of the pictures. */
export const startApp = (): Promise<TestHome> => startTestHome({ disk: { freeBytes: async () => 0, beforeSaving() {} } });

/** The red header while the disk is full, in two themes and on a phone. */
export default async function followSteps({ page, home, takePicture }: PictureTools): Promise<void> {
  await waitForEntries(page, 6);
  await page.resize(1400, 900);
  await page.goTo(`${home.address}/#/admin`);
  await page.waitFor(".disk-full");
  await page.waitFor(".popups", "The disk is full");
  await takePicture("disk-full");
  await page.click(".themes button");
  await page.click("label", "Violet");
  await page.press("Escape");
  await takePicture("disk-full-violet");
  await page.resize(390, 844);
  await takePicture("disk-full-phone");
}
