/**
 * The thread of one flow. It runs the blocks of the flow, and knows nothing about F1: everything comes from the engine as a message, and goes
 * back in the same way. It is started by `thread.ts`, and ended from there too, also in the middle of something.
 */
import { behaviours, type Behaviour, type NodeContext } from "./behaviours.ts";
import { isScript } from "../types/script-types.ts";
import { describeError, startScript } from "./script.ts";
import { connectNodes } from "./node-f1.ts";
import type { FromThread, LogLine, StartedNode, ToThread } from "./thread-messages.ts";

declare const self: Worker;

interface RunningNode {
  readonly id: string;
  /** The number that tells the engine which one hangs. */
  readonly number: number;
  readonly inputs: Record<string, unknown>;
  behaviour: Behaviour;
  /** Of a script. */
  address?: string;
  /** What arrives while the code of a script runs for the first time waits for it. */
  isStarted: Promise<void>;
  hasError: boolean;
  /** How often something has gone wrong. */
  failures: number;
}

const nodes = new Map<string, RunningNode>();
/** Outputs that have been set but not sent. Of several values in the same moment, only the last matters. */
const unsent = new Map<string, Record<string, unknown>>();
const wantedLogs = new Set<string>();
/** How many lines of all the logs are sent at once in a second. Of the rest, the latest are sent when the second is over. */
const mostLines = 100;
let sentLines = 0;
let laterLines: LogLine[] = [];
let nextSecond: Timer | undefined;
/** In characters. A script can write something very long. */
const longestLine = 1000;
/** Whether the nodes have been asked to clean up. What arrives after that is for the next thread. */
let isEnding = false;
let running = new Int32Array(new SharedArrayBuffer(4));

const send = (message: FromThread) => self.postMessage(message);
const nodesAndF1 = connectNodes(send);

function sendOutputs() {
  for (const [node, values] of unsent) send({ is: "outputs", node, values });
  unsent.clear();
}

/** Sent at once, so that the engine has the lines also when the script stops the flow right after. */
function keepLine(line: LogLine) {
  nextSecond ??= setTimeout(() => {
    nextSecond = undefined;
    sentLines = 0;
    if (laterLines.length > 0) send({ is: "lines", lines: laterLines });
    laterLines = [];
  }, 1000);
  if (sentLines++ < mostLines) return send({ is: "lines", lines: [line] });
  laterLines.push(line);
  if (laterLines.length > mostLines) laterLines.shift();
}

function fail(node: RunningNode, error: unknown) {
  node.hasError = true;
  node.failures++;
  send({ is: "error", node: node.id, text: describeError(error, node.address) });
}

/** Runs something of a node, notes that it does, and shows what goes wrong as the error of the node until something succeeds. */
async function run(node: RunningNode, what: () => unknown): Promise<unknown> {
  const { failures } = node;
  const before = Atomics.exchange(running, 0, node.number);
  try {
    let result: unknown;
    try {
      result = what();
    } finally {
      Atomics.store(running, 0, before);
    }
    await result;
    // What went wrong meanwhile, such as in something that is not waited for, is still to be seen.
    if (node.hasError && node.failures === failures) {
      node.hasError = false;
      send({ is: "error", node: node.id });
    }
    return undefined;
  } catch (error) {
    fail(node, error);
    return error;
  }
}

function start({ id, type, settings, ports, inputs, outputs }: StartedNode, number: number) {
  const values = { ...outputs };
  const node: RunningNode = { id, number, inputs: { ...inputs }, behaviour: {}, isStarted: Promise.resolve(), hasError: false, failures: 0 };
  nodes.set(id, node);
  const context: NodeContext = {
    settings,
    ports,
    inputs: node.inputs,
    outputs: values,
    set(output, value) {
      values[output] = value;
      if (unsent.size === 0) queueMicrotask(sendOutputs);
      unsent.set(id, { ...unsent.get(id), [output]: value });
    },
    emit(name, data) {
      // Whoever gets the event finds the outputs as they were when it was sent.
      sendOutputs();
      send({ is: "event", node: id, name, ...(data !== undefined && { data }) });
    },
    setTimeout: (what, milliseconds) => setTimeout(() => void run(node, what), milliseconds),
    f1: nodesAndF1.forNode(id, (what) => void run(node, what)),
  };
  if (!isScript(type)) return void run(node, () => (node.behaviour = behaviours[type]!(context)));
  const { promise, resolve } = Promise.withResolvers<void>();
  node.isStarted = promise;
  void run(node, () => {
    const log = (line: string) => {
      keepLine({ node: id, ts: Date.now(), line: line.slice(0, longestLine) });
      if (wantedLogs.has(id)) send({ is: "log", node: id, line });
    };
    const script = startScript({ ...context, log });
    node.address = script.address;
    node.behaviour = script;
    return script.started;
  }).then(() => resolve());
}

/** For errors in a function that nobody waits for, such as after a forgotten `await`. The address of the script is in the stack. */
function failSomewhere(error: unknown) {
  const { stack = "" } = error instanceof Error ? error : {};
  const scripts = [...nodes.values()].filter(({ address }) => address !== undefined);
  const node = scripts.find(({ address }) => stack.includes(address!)) ?? (scripts.length === 1 ? scripts[0] : undefined);
  if (node) fail(node, error);
  else console.error("Flow plugin: an error in a script:", error);
}
process.on("unhandledRejection", failSomewhere);
process.on("uncaughtException", failSomewhere);

self.onmessage = async ({ data }: MessageEvent<ToThread>) => {
  if (data.do === "ping") return send({ is: "alive" });
  if (data.do === "start") {
    running = new Int32Array(data.running);
    for (const node of data.wantedLogs) wantedLogs.add(node);
    return data.nodes.forEach((node, place) => start(node, place + 1));
  }
  if (data.do === "log") return void (data.isWanted ? wantedLogs.add(data.node) : wantedLogs.delete(data.node));
  if (data.do === "end") {
    isEnding = true;
    await Promise.all([...nodes.values()].map((node) => node.behaviour.cleanup && run(node, () => node.behaviour.cleanup!())));
    sendOutputs();
    return send({ is: "finished" });
  }
  // While `setup` waits for something, it must come before the node is started.
  if (data.do === "answer") return nodesAndF1.answer(data);
  if (isEnding) return;
  if (data.do === "change" || data.do === "event" || data.do === "lost") return nodesAndF1.receive(data);
  const node = nodes.get(data.node)!;
  const before = data.do === "input" ? node.inputs[data.name] : undefined;
  if (data.do === "input") node.inputs[data.name] = data.value;
  if (node.address !== undefined) await node.isStarted;
  if (data.do === "input") return void run(node, () => node.behaviour.input?.(data.name, data.value, before));
  const error = await run(node, () => node.behaviour.call?.(data.name, data.given));
  send({ is: "called", request: data.request, ...(error !== undefined && { error: describeError(error, node.address) }) });
};

send({ is: "ready" });
