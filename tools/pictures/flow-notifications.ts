import type { PictureTools } from "../pictures.ts";

/** The flow that finds low batteries, with its script, and a flow with the two blocks for notifications. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  await page.resize(1500, 1150);
  for (const [name, level] of [["Front door", 9], ["Motion sensor", 60]] as const) {
    const definition = { outputs: { battery: { portType: "state", name: "Battery", valueType: { type: "number@1", unit: "%" } } } } as const;
    owner.announce(name.toLowerCase().replace(" ", "-"), { type: ["device@1"], name, definition, outputs: { battery: { value: level } } } as never);
  }
  const file = await Bun.file(`${import.meta.dir}/../../plugins/flow/examples/low-batteries.f1.json`).json();
  const { flows } = (await owner.call("flow/engine:calls.importFile", { file })) as { flows: string[] };
  await owner.call(`${flows[0]}:calls.deploy`);
  await page.goTo(`${home.address}/#/flow/low-batteries:selected=batteries`);
  await page.waitFor(".details", "Subscribed to");
  await page.waitFor(".popups");
  await takePicture("flow-low-batteries");
  const gate = (await owner.call("flow/engine:calls.create", { name: "Gate" })) as string;
  const nodes = [
    { id: "open", x: 0, y: 0, type: "flow.toggle@1", name: "The gate is open", settings: {} },
    { id: "tell", x: 320, y: 0, type: "flow.send-notification@1", settings: { title: "The gate is open", level: "alarm" } },
    { id: "all", x: 0, y: 240, type: "flow.notifications@1", settings: {} },
  ];
  await owner.call(`${gate}:calls.saveDraft`, { flowGraph: { nodes, links: [{ id: "l1", from: { node: "open", port: "outputs.on" }, to: { node: "tell", port: "inputs.active" } }, { id: "l2", from: { node: "open", port: "outputs.error" }, to: { node: "tell", port: "inputs.errors" } }] } });
  await owner.call(`${gate}:calls.deploy`);
  await owner.call(`${gate}/open:calls.turnOn`);
  await page.evaluate(`void (location.hash = "#/flow/gate:selected=tell")`);
  await page.waitFor(".popups", "The gate is open");
  await takePicture("flow-notification-blocks");
  await page.evaluate(`void (location.hash = "#/flow/gate:selected=open:tab=node")`);
  await page.waitFor(".details [role='table']", "Error");
  await takePicture("flow-error-output");
  owner.patch("office/front-door", { outputs: { error: { value: ["The battery is low"] } } } as never);
  await page.evaluate(`void (location.hash = "#/explorer/office/front-door")`);
  await page.waitFor("main", "The battery is low");
  await takePicture("explorer-error-output");
}
