import type { PictureTools } from "../pictures.ts";

const minute = 60_000;
const scrollTo = (distance: number) => `document.querySelector(".scroller").scrollTo(0, ${distance})`;

/** A dashboard with every type of card, as it is used, while it is edited, in full screen, in another theme, on a tablet and on a phone. */
export default async function followSteps({ page, home, owner, takePicture }: PictureTools): Promise<void> {
  const heatPump = await addHeatPump(owner);
  const view = await owner.call("history/views:calls.create", {
    name: "Heat pump, the last day",
    view: { shown: [{ object: heatPump, output: "warm" }, { object: heatPump, output: "running" }], period: { length: 24 * 60 * minute } },
  });
  const flow = await deployFlow(owner, heatPump);
  const board = (await owner.call("dashboard/dashboards:calls.create", { name: "Living room", layout: { screen: "computer", columns: 48, cards: cardsWith({ heatPump, view, flow, doorbell: `${owner.name}/doorbell` }) } })) as string;
  await owner.call("dashboard/dashboards:calls.create", { name: "Kitchen" });

  await page.resize(1400, 950);
  await page.goTo(`${home.address}/#/dashboard/${board.split("/")[1]}`);
  await page.reload();
  await page.waitFor('[data-card="view"] path.line');
  await Bun.sleep(1200);
  await takePicture("dashboard");

  await page.click(".toolbar button", "Edit");
  await page.click('[data-card="warm"]');
  await takePicture("dashboard-editing");
  await page.click('[data-card="graph"]');
  await takePicture("dashboard-editing-node");
  await page.click(".toolbar button", "Cancel");

  await page.press("F11");
  await Bun.sleep(400);
  await page.evaluate(scrollTo(999));
  await takePicture("dashboard-full-screen");
  await page.press("F11");

  await page.click(".themes button");
  await page.click("label", "Violet");
  await page.press("Escape");
  await takePicture("dashboard-violet");

  await page.resize(800, 1000);
  await takePicture("dashboard-tablet");
  await page.resize(390, 844);
  await page.waitFor(".stacked");
  await takePicture("dashboard-phone");
  await page.evaluate(scrollTo(900));
  await takePicture("dashboard-phone-further-down");
}

/** Announces a heat pump and records a day of it. Returns its ID. */
async function addHeatPump(owner: PictureTools["owner"]): Promise<string> {
  const now = Date.now();
  const recorded = (name: string, valueType: unknown) => ({ portType: "state", valueType, name, recording: true });
  const outputsAt = (step: number) => {
    const ts = now - (1300 - step * 50) * minute;
    return { warm: { value: 20 + ((step * 7) % 11) / 2, ts }, running: { value: step % 3 !== 0, ts }, mode: { value: step % 4 ? "heat" : "idle", ts } };
  };
  const heatPump = owner.announce("heat", {
    name: "Heat pump",
    type: ["pump@1", "device@1"],
    tags: { room: ["Cellar"] },
    definition: {
      outputs: {
        warm: recorded("Temperature", { type: "number@1", unit: "°C" }),
        running: recorded("Running", "boolean@1"),
        mode: recorded("Mode", { type: "string@1", choices: [{ value: "heat", name: "Heating" }, { value: "idle", name: "Idle" }] }),
      },
      calls: { defrost: { name: "Defrost now" } },
    },
    outputs: outputsAt(0),
    onCall: { defrost() {} },
  } as never);
  await Bun.sleep(200);
  for (let step = 1; step < 25; step++) {
    heatPump.patch({ outputs: outputsAt(step) } as never);
    // Otherwise only the last of them would be recorded.
    await Bun.sleep(12);
  }
  return `${owner.name}/heat`;
}

/** A flow with a graph, a slider and a button, which can be shown on cards. Returns its ID. */
async function deployFlow(owner: PictureTools["owner"], heatPump: string): Promise<string> {
  const flow = (await owner.call("flow/engine:calls.create", { name: "Warm water" })) as string;
  await owner.call(`${flow}:calls.saveDraft`, {
    drawing: {
      nodes: [
        { id: "pump", x: 0, y: 0, object: heatPump },
        { id: "graph", x: 300, y: 0, type: "flow.graph@1", settings: { seconds: "86400" }, name: "Warmth" },
        { id: "slider", x: 0, y: 300, type: "flow.slider@1", settings: { unit: "°C" }, name: "Wanted" },
        { id: "button", x: 0, y: 400, type: "flow.button@2", settings: {}, name: "Boost" },
      ],
      links: [
        { id: "warm", from: { node: "pump", port: "outputs.warm" }, to: { node: "graph", port: "inputs.value1" } },
        { id: "running", from: { node: "pump", port: "outputs.running" }, to: { node: "graph", port: "inputs.value2" } },
      ],
    },
  });
  await owner.call(`${flow}:calls.deploy`, {});
  await Bun.sleep(500);
  return flow;
}

/** The place of each card is its column and row, and then its width and height, each in blocks of four steps. */
function cardsWith({ heatPump, view, flow, doorbell }: { heatPump: string; view: unknown; flow: string; doorbell: string }) {
  const card = (key: string, [x, y, width, height]: [number, number, number, number], more: object) => ({ key, x: x * 4, y: y * 4, width: width * 4, height: height * 4, ...more });
  const device = (id: string) => ({ type: "object", object: `home-assistant/device/${id}` });
  const value = (output: string, more: object = {}) => ({ type: "value", object: heatPump, output, ...more });
  return [
    card("lamps", [0, 0, 12, 1], { type: "heading", text: "Lamps" }),
    card("lamp", [0, 1, 3, 3], device("lamp")),
    card("floor-lamp", [3, 1, 3, 2], device("floor_lamp")),
    card("outlet", [6, 1, 3, 2], device("left")),
    card("doorbell", [9, 1, 3, 4], { type: "object", object: doorbell, ports: ["night", "volume", "light", "sensitivity", "greeting", "find"] }),
    card("heating", [0, 5, 12, 1], { type: "heading", text: "Heating" }),
    card("view", [0, 6, 6, 5], { type: "object", object: view }),
    card("warm", [6, 6, 2, 2], value("warm")),
    card("running", [8, 6, 2, 2], value("running")),
    card("mode", [10, 6, 2, 2], value("mode", { name: "Pump mode" })),
    card("warm-low", [6, 8, 2, 1], value("warm")),
    card("pump", [8, 8, 3, 3], { type: "object", object: heatPump }),
    card("gauge", [6, 9, 2, 2], value("warm", { gauge: { min: 0, max: 50 } })),
    card("graph", [0, 11, 5, 4], { type: "object", object: `${flow}/graph` }),
    card("slider", [5, 11, 2, 1.5], { type: "object", object: `${flow}/slider` }),
    card("button", [7, 11, 1.25, 1.5], { type: "object", object: `${flow}/button` }),
    card("small-button", [8.25, 11, 0.75, 0.75], { type: "object", object: `${flow}/button`, name: "Go" }),
    card("call", [7, 12.5, 2, 0.75], { type: "object", object: heatPump, ports: ["defrost"] }),
    card("low", [7, 13.25, 2, 1], { type: "object", object: heatPump, ports: ["running"] }),
    card("large-gauge", [9, 11, 3, 4], value("warm", { gauge: { min: 10, max: 30 } })),
  ];
}
