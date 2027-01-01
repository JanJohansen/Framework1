import { joined } from "./sound.ts";

/** One answer to a request. A request can have several, such as sound while it is made. */
export interface Answer {
  readonly data: Uint8Array;
  readonly [field: string]: unknown;
}

/** A request, without its number. `do` says what is to be done, as `server.py` knows it. */
export type PythonRequest = { readonly do: string; readonly [field: string]: unknown };

/**
 * Runs a program that has models, and talks to it through its standard input and output, as `python/server.py` describes. The program is started by the first
 * request. What its libraries write is in the log as usual lines, and only what fails is there as an error. If it ends by itself, what was asked fails with the reason, and the next request starts it again. Get one with `createPythonServer`.
 */
export interface PythonServer {
  /** Gives each answer when it comes. Ends the request when nobody reads any more, or when `signal` says so. Fails with what the program says is wrong. */
  ask(request: PythonRequest, data?: Uint8Array, signal?: AbortSignal): AsyncGenerator<Answer>;
  /** Ends the program, which gives back all memory. It can be used again afterwards. */
  end(): Promise<void>;
}

export interface PythonServerOptions {
  readonly command: readonly string[];
  /** In addition to the usual ones. */
  readonly environment?: Record<string, string>;
  /** Called when the program has ended by itself, so what it had loaded is gone. */
  onEnded?(): void;
}

/** What waits for the answers to one request. */
interface Waiting {
  add(answer: Answer): void;
  fail(error: Error): void;
}

interface Running {
  readonly child: Bun.Subprocess<"pipe", "pipe", "pipe">;
  readonly waiting: Map<number, Waiting>;
  isEnding: boolean;
}

/** How many of the last lines that the program has written are told when it ends by itself. */
const toldLines = 3;
/** In milliseconds. How long a program that is to end gets, before it is ended without being asked. */
const endWithin = 5000;
const newline = 10;

export function createPythonServer({ command, environment = {}, onEnded }: PythonServerOptions): PythonServer {
  let running: Running | undefined;
  let lastNumber = 0;

  function start(): Running {
    // `F1_SECRET` and the others are only for the plugin.
    const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("F1_")));
    const child = Bun.spawn([...command], { env: { ...inherited, ...environment }, stdin: "pipe", stdout: "pipe", stderr: "pipe", windowsHide: true });
    const started: Running = { child, waiting: new Map(), isEnding: false };
    running = started;
    const lines: string[] = [];
    // Libraries write progress and other things that are no errors there too.
    const heardLines = readLines(child.stderr, (line) => {
      console.log(line);
      if (line.trim() !== "") lines.push(line.trim());
      if (lines.length > toldLines) lines.shift();
    });
    const heardAnswers = readAnswers(child.stdout, (answer) => {
      if (typeof answer.trace === "string") console.error(answer.trace.trimEnd());
      started.waiting.get(answer.request as number)?.add(answer);
    }).catch((error: unknown) => {
      console.error(error);
      child.kill();
    });
    void Promise.all([child.exited, heardLines, heardAnswers]).then(([code]) => {
      if (running === started) running = undefined;
      const reason = started.isEnding ? "The models were unloaded meanwhile" : `The program with the models has ended (exit code ${code})${lines.length > 0 ? `: ${lines.join(" ")}` : ""}`;
      for (const waiting of [...started.waiting.values()]) waiting.fail(new Error(reason));
      if (started.isEnding) return;
      console.error(reason);
      onEnded?.();
    });
    return started;
  }

  function send({ child }: Running, message: object, data: Uint8Array = new Uint8Array()) {
    child.stdin.write(joined([new TextEncoder().encode(`${JSON.stringify({ ...message, bytes: data.length })}\n`), data]));
    child.stdin.flush();
  }

  return {
    async *ask(request, data, signal) {
      signal?.throwIfAborted();
      const server = running && !running.isEnding ? running : start();
      const number = ++lastNumber;
      const arrived: Answer[] = [];
      let failure: Error | undefined;
      let wake = () => {};
      server.waiting.set(number, {
        add: (answer) => (arrived.push(answer), wake()),
        fail: (error) => ((failure = error), wake()),
      });
      const abort = () => ((failure = signal!.reason as Error), wake());
      signal?.addEventListener("abort", abort, { once: true });
      let isFinished = false;
      try {
        send(server, { ...request, request: number }, data);
        while (true) {
          while (arrived.length > 0 && !signal?.aborted) {
            const answer = arrived.shift()!;
            if (typeof answer.error === "string") {
              isFinished = true;
              throw new Error(answer.error);
            }
            isFinished = answer.last === true;
            // The last one can be only that it is finished.
            if (answer.data.length > 0 || Object.keys(answer).length > 4 || !isFinished) yield answer;
            if (isFinished) return;
          }
          if (failure) throw failure;
          await new Promise<void>((resolve) => (wake = resolve));
        }
      } finally {
        signal?.removeEventListener("abort", abort);
        server.waiting.delete(number);
        if (!isFinished && running === server) send(server, { do: "cancel", request: ++lastNumber, cancels: number });
      }
    },

    async end() {
      if (!running) return;
      const { child } = running;
      running.isEnding = true;
      child.stdin.end();
      const timer = setTimeout(() => child.kill(), endWithin);
      await child.exited;
      clearTimeout(timer);
    },
  };
}

/** Reads lines of JSON, each followed by its bytes. */
async function readAnswers(output: ReadableStream<Uint8Array>, tell: (answer: Answer) => void): Promise<void> {
  let left: Uint8Array = new Uint8Array();
  /** What has come since `left` was put together, so that a long answer is not copied for each of its pieces. */
  let more: Uint8Array[] = [];
  let length = 0;
  let needed = 1;
  let header: { bytes: number } | undefined;
  for await (const piece of output) {
    more.push(piece);
    length += piece.length;
    if (length < needed) continue;
    left = joined([left, ...more]);
    more = [];
    while (true) {
      if (!header) {
        const end = left.indexOf(newline);
        if (end < 0) break;
        header = JSON.parse(new TextDecoder().decode(left.subarray(0, end))) as { bytes: number };
        left = left.subarray(end + 1);
      }
      if (left.length < header.bytes) break;
      tell({ ...header, data: left.slice(0, header.bytes) });
      left = left.subarray(header.bytes);
      header = undefined;
    }
    length = left.length;
    needed = header?.bytes ?? left.length + 1;
  }
}

async function readLines(output: ReadableStream<Uint8Array>, tell: (line: string) => void): Promise<void> {
  const decoder = new TextDecoder();
  let left = "";
  for await (const piece of output) {
    const lines = (left + decoder.decode(piece, { stream: true })).split(/\r?\n|\r/);
    left = lines.pop()!;
    lines.forEach(tell);
  }
  if (left !== "") tell(left);
}
