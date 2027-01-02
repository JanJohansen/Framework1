import { defineType, type Client, type LiveObject } from "@f1/sdk";
import { startTestHub, type HeldTimers, type TestHub } from "@f1/test-hub";
import { startFlowEngine, type FlowEngine } from "../src/plugin-server/engine.ts";
import type { ThreadTimes } from "../src/plugin-server/thread.ts";
import type { DrawnLink, DrawnNode, BlockNode } from "../src/types/flow-graph.ts";

const switchType = defineType({
  name: "home.switch@1",
  outputs: { on: { portType: "state", valueType: "boolean@1" }, level: { portType: "state", valueType: "number@1" }, pressed: { portType: "event" }, chosen: { portType: "event", valueType: "string@1" } },
});
const lampType = defineType({
  name: "home.lamp@1",
  inputs: { on: { portType: "state", valueType: "boolean@1" }, level: { portType: "state", valueType: "number@1" }, effect: { portType: "state", valueType: { type: "enum@1", choices: [{ value: "calm" }, { value: "party" }] } } },
  outputs: { on: { portType: "state", valueType: "boolean@1" } },
  calls: { blink: {} },
});

/**
 * F1 with the flow engine and a made-up home, for the tests: `home/switch` with the outputs `on`, `level`, `pressed` and `chosen`, and `home/lamp` with
 * the inputs `on`, `level` and `effect` and the call `blink`. `asked` holds everything that the lamp has been asked for, in order.
 */
export interface RunningFlows {
  hub: TestHub;
  /** An administrator. */
  browser: Client;
  asked: unknown[];
  home: { switch: ReturnType<typeof announceSwitch>; client: Client };
  plugin: Client;
  engine: FlowEngine;
  /** Starts the engine again, as after an update of the plugin. `whileAway` runs when it is gone. */
  restartEngine(whileAway?: () => unknown): Promise<void>;
  /** Starts all of F1 again. The switch has the given outputs then. Only with a file. */
  restartAll(outputs?: SwitchOutputs): Promise<void>;
  /** Makes a flow and lets it run. Returns its ID. */
  runFlow(nodes: readonly DrawnNode[], links?: readonly DrawnLink[], name?: string): Promise<string>;
  /** Draws the flow again and deploys it. */
  redraw(flow: string, nodes: readonly DrawnNode[], links?: readonly DrawnLink[]): Promise<void>;
  /** Waits until the value at the address is the wanted one. The time limit of the test ends it if it never happens. */
  untilIs(address: string, wanted: unknown): Promise<void>;
  read(address: string): Promise<unknown>;
  object(id: string): Promise<LiveObject>;
  /** Until all that is on its way has arrived, also through a thread. */
  settled(): Promise<void>;
  stop(): Promise<void>;
}

type SwitchOutputs = { on?: { value: boolean }; level?: { value: number } };

const announceSwitch = (client: Client, outputs: SwitchOutputs = {}) => client.announce("switch", { type: [switchType], name: "Switch", outputs });

/**
 * So long that they never pass in a test, however busy the computer is. A test about a thread that hangs or never cleans up lets them pass itself, with
 * `holdTimers(threadTimes.checkEvery)`.
 */
export const threadTimes: ThreadTimes = { checkEvery: 60_001, missedChecks: 5, cleanup: 120_001 };

export async function startFlows({ file }: { file?: string } = {}): Promise<RunningFlows> {
  const asked: unknown[] = [];
  const options = { file, approveAll: false, plugins: ["flow", "home"], pluginSecret: "made-up" };

  async function startAll(outputs?: SwitchOutputs) {
    const hub = await startTestHub(options);
    const home = await hub.connect("home", { secret: "made-up" });
    const switched = announceSwitch(home, outputs);
    const lamp = home.announce("lamp", {
      type: [lampType],
      name: "Lamp",
      onInput: {
        on(value) {
          asked.push({ on: value });
          lamp.patch({ outputs: { on: { value } } });
        },
        level: (value) => void asked.push({ level: value }),
        effect: (value) => void asked.push({ effect: value }),
      },
      onCall: { blink: () => void asked.push("blink") },
    });
    const browser = await hub.connect("browser", { secret: "another", onWaiting: async (_, enter) => enter(await hub.createAdministratorCode()) });
    browser.onError((error) => console.error("browser:", error.message));
    const plugin = await hub.connect("flow", { secret: "made-up" });
    return { hub, browser, plugin, home: { switch: switched, client: home }, engine: await startFlowEngine(plugin, threadTimes) };
  }

  const flows: RunningFlows = {
    ...(await startAll()),
    asked,
    async restartEngine(whileAway) {
      flows.engine.stop();
      flows.plugin.close();
      await whileAway?.();
      flows.plugin = await flows.hub.connect("flow", { secret: "made-up" });
      flows.engine = await startFlowEngine(flows.plugin, threadTimes);
    },
    async restartAll(outputs) {
      flows.engine.stop();
      await flows.hub.stop();
      Object.assign(flows, await startAll(outputs));
    },
    async runFlow(nodes, links = [], name = "Test") {
      const id = (await flows.browser.call("flow/engine:calls.create", { name })) as string;
      await flows.redraw(id, nodes, links);
      return id;
    },
    async redraw(flow, nodes, links = []) {
      await flows.browser.call(`${flow}:calls.saveDraft`, { flowGraph: { nodes: [...nodes, block(probe, "set-value")], links } });
      await flows.browser.call(`${flow}:calls.deploy`);
      await flows.settled();
    },
    async untilIs(address, wanted) {
      while (JSON.stringify(await flows.read(address)) !== JSON.stringify(wanted)) await Bun.sleep(1);
    },
    read: (address) => flows.browser.get(address).catch(() => undefined),
    object: (id) => flows.browser.get(id) as Promise<LiveObject>,
    async settled() {
      const ids = Object.keys(await flows.browser.get({ owner: "flow" })).filter((id) => id.endsWith(`/${probe}`));
      // Something can go through several nodes and links, one after the other.
      for (let round = 0; round < 4; round++) {
        await Promise.all(ids.map((id) => flows.browser.call(`${id}:calls.send`).catch(() => {})));
        await flows.browser.get("nobody/nothing").catch(() => {});
      }
    },
    async stop() {
      flows.engine.stop();
      await flows.hub.stop();
    },
  };
  return flows;
}

/**
 * Lets the time pass until a thread that never ends has been stopped. Wait for `whenBusy` first. `others` are flows that go on: their threads get
 * the time to answer each check.
 */
export async function stopHanging(flows: RunningFlows, hanging: string, checks: HeldTimers, others: string[] = []): Promise<void> {
  while ((await flows.read(`${hanging}:outputs.running.value`)) !== false) {
    checks.pass();
    for (const other of others) await flows.browser.call(`${other}/${probe}:calls.send`);
  }
}

/** Code for a script, which tells that it is reached. Get what is told with `whenBusy` before it can run. */
export const sayBusy = `new BroadcastChannel("busy").postMessage("now");`;
export function whenBusy(): Promise<void> {
  const channel = new BroadcastChannel("busy");
  return new Promise((resolve) => {
    channel.onmessage = () => {
      channel.close();
      resolve();
    };
  });
}

/** A node that is in every flow, and does nothing that matters. When it has answered, its thread has done everything that came before. */
export const probe = "probe";

let nextPlace = 0;
/** A block, as it is drawn. The version of the type is 1 when the name has none. */
export const block = (id: string, type: string, settings: Record<string, unknown> = {}): BlockNode => ({ id, x: nextPlace++, y: 0, type: `flow.${type}${type.includes("@") ? "" : "@1"}`, settings });
/** The two nodes of the made-up home. */
export const theSwitch: DrawnNode = { id: "source", x: 0, y: 0, object: "home/switch", name: "Switch" };
export const theLamp: DrawnNode = { id: "lamp", x: 0, y: 0, object: "home/lamp", name: "Lamp" };

/** Links in short form, such as `source.on > toggle.on` for an input and `source.pressed > toggle.toggle()` for a call. */
export const linked = (...links: string[]): DrawnLink[] =>
  links.map((text, place) => {
    const [from, to] = text.split(" > ").map((end) => end.split(".")) as [[string, string], [string, string]];
    const isCall = to[1].endsWith("()");
    return { id: `l${place + 1}`, from: { node: from[0], port: `outputs.${from[1]}` }, to: { node: to[0], port: isCall ? `calls.${to[1].slice(0, -2)}` : `inputs.${to[1]}` } };
  });

/**
 * What went wrong. For something that takes a while, `rejects` cannot be used: Bun then runs the rest of the program inside of it, and a connection whose
 * message was being handled sends nothing until it is over.
 */
export const problemOf = (promise: Promise<unknown>) => promise.then(() => "nothing", (error: Error) => error.message);
