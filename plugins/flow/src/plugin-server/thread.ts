import type { Ask, FromThread, LogLine, StartedNode, ToThread } from "./thread-messages.ts";

/** How long a thread can be silent. A test uses shorter times. */
export interface ThreadTimes {
  /** In milliseconds. */
  checkEvery: number;
  /** How many checks in a row can be without an answer. They are counted instead of the time, since the computer can have been asleep. */
  missedChecks: number;
  /** In milliseconds. How long the scripts have to clean up when the flow stops. */
  cleanup: number;
}

export const usualThreadTimes: ThreadTimes = { checkEvery: 1000, missedChecks: 5, cleanup: 1000 };

/** What is told about a thread. Nothing is told after `stop` has finished, or after `kill`. */
export interface ThreadEvents {
  outputs(node: string, values: Record<string, unknown>): void;
  event(node: string, name: string, data: unknown): void;
  /** `undefined` when the node works again. */
  error(node: string, text: string | undefined): void;
  /** A line in a log that somebody follows. */
  log(node: string, line: string): void;
  /** The same for all logs, also those that nobody follows. */
  lines(lines: readonly LogLine[]): void;
  /** A node wants something from F1. It gets what the promise gives, also while it cleans up. */
  ask(node: string, ask: Ask): Promise<unknown>;
  unsubscribe(subscription: number): void;
  /** The thread has ended, because it did not answer or by itself. `node` is the one that it was running, if that is known. */
  ended(reason: "hangs" | "ended", node: string | undefined): void;
}

/** The thread of a flow, as the engine sees it. */
export interface FlowThread {
  input(node: string, name: string, value: unknown): void;
  /** Finished when the node has done it. Fails with the error of the node, or when the thread ends meanwhile. */
  call(node: string, name: string, given: Record<string, unknown>): Promise<void>;
  setLogWanted(node: string, isWanted: boolean): void;
  /** What is new about something that a node subscribes to. */
  tell(news: Extract<ToThread, { do: "change" | "event" | "lost" }>): void;
  /** Lets the scripts clean up, and ends the thread. What they set meanwhile is still told. */
  stop(): Promise<void>;
  /** Ends the thread at once. */
  kill(): void;
}

/**
 * Starts the nodes in a thread of their own, and looks after it, so that a script that never ends cannot stop anything else. `wantedLogs` are the nodes whose
 * log somebody follows already.
 */
export function startThread(nodes: readonly StartedNode[], wantedLogs: readonly string[], events: ThreadEvents, { checkEvery, missedChecks, cleanup }: ThreadTimes): FlowThread {
  const worker = new Worker(new URL("./flow-thread.ts", import.meta.url).href);
  const running = new Int32Array(new SharedArrayBuffer(4));
  const calls = new Map<number, PromiseWithResolvers<void>>();
  let lastRequest = 0;
  let isReady = false;
  let isOver = false;
  /** Finished when the scripts have cleaned up, or the thread has ended before that. Only while it is being stopped. */
  let ending: PromiseWithResolvers<void> | undefined;
  /** Checks since the last answer. */
  let missed = 0;

  const send = (message: ToThread) => void (isOver || worker.postMessage(message));

  function end() {
    if (isOver) return false;
    isOver = true;
    clearInterval(checking);
    worker.terminate();
    for (const { reject } of calls.values()) reject(new Error("The flow has been stopped"));
    calls.clear();
    ending?.resolve();
    return true;
  }

  function endedBecause(reason: "hangs" | "ended") {
    if (end() && !ending) events.ended(reason, nodes[Atomics.load(running, 0) - 1]?.id);
  }

  const checking = setInterval(() => {
    // Until the thread has been loaded, it is the computer that is slow and not a script.
    if (!isReady) return;
    if (missed++ >= missedChecks) return endedBecause("hangs");
    send({ do: "ping" });
  }, checkEvery);

  worker.onmessage = ({ data }: MessageEvent<FromThread>) => {
    if (isOver) return;
    missed = 0;
    if (data.is === "ready") isReady = true;
    else if (data.is === "finished") ending?.resolve();
    else if (data.is === "outputs") events.outputs(data.node, data.values);
    else if (data.is === "event") events.event(data.node, data.name, data.data);
    else if (data.is === "error") events.error(data.node, data.text);
    else if (data.is === "log") events.log(data.node, data.line);
    else if (data.is === "lines") events.lines(data.lines);
    else if (data.is === "unsubscribe") events.unsubscribe(data.subscription);
    else if (data.is === "ask") {
      const { request } = data;
      events.ask(data.node, data.ask).then(
        (value) => send({ do: "answer", request, value }),
        (error: Error) => send({ do: "answer", request, error: error.message }),
      );
    } else if (data.is === "called") {
      const waiting = calls.get(data.request);
      calls.delete(data.request);
      if (data.error === undefined) waiting?.resolve();
      else waiting?.reject(new Error(data.error));
    }
  };
  worker.onerror = (error) => console.error(`Flow plugin: a thread has failed: ${error.message}`);
  worker.addEventListener("close", () => endedBecause("ended"));
  send({ do: "start", nodes, wantedLogs, running: running.buffer as SharedArrayBuffer });

  return {
    input: (node, name, value) => send({ do: "input", node, name, value }),
    call(node, name, given) {
      if (isOver) return Promise.reject(new Error("The flow has been stopped"));
      const request = ++lastRequest;
      const waiting = Promise.withResolvers<void>();
      calls.set(request, waiting);
      send({ do: "call", node, name, given, request });
      return waiting.promise;
    },
    setLogWanted: (node, isWanted) => send({ do: "log", node, isWanted }),
    tell: send,
    async stop() {
      if (isOver) return;
      // One that has not been loaded yet has nothing to clean up.
      if (isReady) {
        ending ??= Promise.withResolvers<void>();
        send({ do: "end" });
        const limit = setTimeout(ending.resolve, cleanup);
        await ending.promise;
        clearTimeout(limit);
      }
      end();
    },
    kill: () => void end(),
  };
}
