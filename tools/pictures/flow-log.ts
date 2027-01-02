import type { PictureTools } from "../pictures.ts";

/** The block Log with a script that writes in it: at its end, scrolled up, with the date, and on a dashboard. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  await page.resize(1500, 950);
  const flow = (await owner.call("flow/engine:calls.create", { name: "Batteries" })) as string;
  const code = `function setup() {
  log("Checking 23 devices");
  for (let device = 1; device <= 60; device++) log("Motion sensor " + device + ":", (device * 37) % 100, "%");
  log("A longer line, which says a little more about what the script has found and therefore does not fit in the width of the node, so that it wraps");
  log({ found: 23, low: ["Front door", "Garden"] });
}`;
  const nodes = (time: string) => [
    { id: "find", x: 0, y: 0, type: "flow.script@1", name: "Find low batteries", settings: { code } },
    { id: "log", x: 320, y: 0, width: 480, height: 240, type: "flow.log@1", name: "Battery log", settings: { time } },
    { id: "dated", x: 320, y: 280, width: 480, height: 240, type: "flow.log@1", name: "With the date", settings: { time: "utc" } },
  ];
  const links = ["log", "dated"].map((to) => ({ id: `l${to}`, from: { node: "find", port: "outputs.log" }, to: { node: to, port: "calls.write" } }));
  await owner.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: nodes("milliseconds"), links } });
  await owner.call(`${flow}:calls.deploy`);
  await page.goTo(`${home.address}/#/${flow}:selected=log`);
  await page.waitFor('[data-node="log"] .box', "wraps");
  await page.standStill();
  await takePicture("flow-log");
  await page.turnWheel('[data-node="log"] .box', -400);
  await page.waitFor('[data-node="log"] .to-end');
  await page.standStill();
  await takePicture("flow-log-scrolled-up");
  const cards = [{ key: "log", x: 0, y: 0, width: 24, height: 16, type: "object", object: `${flow}/log` }];
  const board = (await owner.call("dashboard/dashboards:calls.create", { name: "Logs", layout: { screen: "computer", columns: 48, cards } })) as string;
  await page.goTo(`${home.address}/#/dashboard/${board.split("/")[1]}`);
  await page.waitFor('[data-card="log"] .box', "wraps");
  await page.standStill();
  await takePicture("flow-log-dashboard");
}
