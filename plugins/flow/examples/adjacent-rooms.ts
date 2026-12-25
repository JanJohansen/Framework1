/**
 * Lights that dim up in the rooms beside the one where somebody moves, from an idea of the owner. Each room is a node of the same script type, and
 * the links between the rooms follow the layout of the home. How much light a room gets is written on its node, as default values. Here the kitchen and the office are both beside the hallway.
 *
 * `bun plugins/flow/examples/adjacent-rooms.ts` adds the type and the flow to the F1 that runs on this computer. The flow is not deployed. It must first be approved
 * as an administrator in Admin. The motion sensors are toggles, and no lamps are linked, so that it can be tried without affecting the home. To use it,
 * link real sensors to `motion`, and `brightness` to the brightness of the lamps.
 */
import { connect, type Client } from "@f1/sdk";
import type { DrawnLink, Drawing, BlockNode } from "../src/types/drawing.ts";
import { nameOfVersion, slugOf, type ScriptContent } from "../src/types/script-types.ts";

const code = `function update() {
  const isAdjacent =
    inputs.adjacentA.value ||
    inputs.adjacentB.value;
  outputs.brightness.value =
    inputs.motion.value ? inputs.full.value
    : isAdjacent ? inputs.dimmed.value
    : 0;
}

function setup() {
  inputs.motion.onChange(update);
  inputs.adjacentA.onChange(update);
  inputs.adjacentB.onChange(update);
  inputs.full.onChange(update);
  inputs.dimmed.onChange(update);
  // Inputs keep their values across restarts.
  update();
}

function cleanup() {
  outputs.brightness.value = 0;
}
`;

/** The two brightnesses are in percent. */
const roomType: ScriptContent = {
  inputs: [
    ...["motion", "adjacentA", "adjacentB"].map((name) => ({ name, valueType: "boolean@1" })),
    { name: "full", valueType: "number@1", startsWith: 100 },
    { name: "dimmed", valueType: "number@1", startsWith: 15 },
  ],
  calls: [],
  outputs: [{ name: "brightness", valueType: "number@1" }],
  events: [],
  code,
};

const motionSensor = (id: string, name: string, y: number): BlockNode => ({ id, name, x: 0, y, type: "flow.toggle@1", settings: {} });
const room = (id: string, name: string, y: number, type: string, dimmed: number): BlockNode => ({ id, name, x: 400, y, type, settings: {}, values: { full: 100, dimmed } });
const link = (id: string, sensor: string, toRoom: string, input: string): DrawnLink => ({ id, from: { node: sensor, port: "outputs.on" }, to: { node: toRoom, port: `inputs.${input}` } });

/** `type` is the version of the script type that the rooms have. */
const adjacentRooms = (type: string): Drawing => ({
  nodes: [
    motionSensor("kitchenMotion", "Kitchen motion", 0),
    motionSensor("hallwayMotion", "Hallway motion", 240),
    motionSensor("officeMotion", "Office motion", 480),
    room("kitchen", "Kitchen", 0, type, 15),
    room("hallway", "Hallway", 240, type, 30),
    room("office", "Office", 480, type, 15),
  ],
  links: [
    link("l1", "kitchenMotion", "kitchen", "motion"),
    link("l2", "hallwayMotion", "hallway", "motion"),
    link("l3", "officeMotion", "office", "motion"),
    link("l4", "hallwayMotion", "kitchen", "adjacentA"),
    link("l5", "hallwayMotion", "office", "adjacentA"),
    link("l6", "kitchenMotion", "hallway", "adjacentA"),
    link("l7", "officeMotion", "hallway", "adjacentB"),
  ],
});

/** Makes the script type, and the flow with the example as its draft. Returns the ID of the flow. The client must be an administrator. */
export async function addAdjacentRooms(f1: Client): Promise<string> {
  const type = (await f1.call("flow/engine:calls.createScriptType", {
    name: "Room with neighbours",
    description: "Lights a room when somebody moves in it, and dims the light up when somebody moves beside it",
    category: "Lights",
    version: roomType,
  })) as string;
  const flow = (await f1.call("flow/engine:calls.create", { name: "Adjacent rooms" })) as string;
  await f1.call(`${flow}:calls.saveDraft`, { drawing: adjacentRooms(nameOfVersion(slugOf(type), 1)) });
  return flow;
}

if (import.meta.main) {
  // Another name each time, since nothing is saved here that could prove that it is the same client.
  const name = `example-${crypto.randomUUID().slice(0, 4)}`;
  const f1 = await connect({
    url: process.argv[2] ?? `ws://localhost:${process.env.F1_PORT || 4100}`,
    name,
    description: "Adds the example with adjacent rooms",
    secret: crypto.randomUUID(),
    onWaiting: (waitingCode) => console.log(`Approve "${name}" as an administrator in Admin. Its code is ${waitingCode}`),
  });
  try {
    console.log(`Added ${await addAdjacentRooms(f1)}. Deploy it in the flow editor to try it`);
    await f1.call(`client/${name}:calls.setAdministrator`, { value: false });
    console.log(`"${name}" is no longer an administrator, and can be disabled and withdrawn in Admin`);
  } catch (error) {
    console.error(`It could not be added: ${(error as Error).message}`);
    process.exitCode = 1;
  }
  f1.close();
}
