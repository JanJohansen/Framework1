import { notificationsFrom } from "../../packages/sdk/src/index.ts";
import { waitForEntries } from "../../apps/server/browser-test/home.ts";
import type { PictureTools } from "../pictures.ts";

/** The popups of all levels, the window of the bell, and the notification center with its three parts, also in light colours and on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const batteries = notificationsFrom(owner, "batteries", { name: "Low batteries", description: "Tells when the battery of a device is low" });
  const doors = notificationsFrom(owner, "doors", { name: "Doors and windows" });
  await waitForEntries(page, 6);
  await page.resize(1400, 900);
  await page.goTo(`${home.address}/#/explorer`);
  await page.waitFor(".bell");
  await batteries.show({ key: "door", title: "The front door has a low battery", text: "9 % is left", level: "warning", leadsTo: "#/explorer" });
  await doors.show({ key: "freezer", title: "The freezer is open", text: "It has been open for 10 minutes", level: "alarm" });
  await doors.show({ title: "The post has come" });
  await batteries.show({ key: "hall", title: "The motion sensor in the hall has a low battery", text: "12 % is left", level: "warning" });
  await page.waitFor(".popups .more");
  await takePicture("notifications-popups");
  await page.click(".bell > button");
  await takePicture("notifications-bell");
  await page.press("Escape");
  await page.evaluate(`void (location.hash = "#/notifications")`);
  await page.waitFor("main li");
  await takePicture("notifications-now");
  await page.click("main li:nth-child(3) button");
  await page.evaluate(`void (location.hash = "#/notifications/earlier")`);
  await page.waitFor("main li");
  await takePicture("notifications-earlier");
  await page.evaluate(`void (location.hash = "#/notifications/sources")`);
  await page.waitFor("main table select");
  await takePicture("notifications-sources");
  await page.click(".colours button");
  await page.click("label", "Light");
  await page.press("Escape");
  await takePicture("notifications-light");
  await page.resize(390, 844);
  await takePicture("notifications-phone");
}
