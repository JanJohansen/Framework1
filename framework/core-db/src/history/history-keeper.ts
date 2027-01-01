import { F1Error, type History, type HistoryRequest } from "@f1/protocol";
import type { HistoryAnswer, HistoryQuestion } from "./history-thread.ts";
import type { RenamedOwners } from "../renamed-owners.ts";
import type { PortSize } from "./port-size.ts";
import { openHistoryStorage, type HistoryChange, type HistorySize, type HistoryStorage, type MissingPeriod, type ToldHistory } from "./storage.ts";

/**
 * Saves and reads history without holding up the server. `createHistoryKeeper` makes it. What is saved is collected and handed over a few
 * times a second, and an answer always includes everything that was saved before the question. With a file, the work is done on a thread
 * of its own, which is started the first time there is something to do.
 */
export interface HistoryKeeper {
  save(change: HistoryChange): void;
  read(address: string, request: HistoryRequest): Promise<Omit<History, "recording">>;
  /** Deletes the history of a port, or of all ports of an object. */
  remove(target: string): Promise<void>;
  /** The times that ended before `end` in which nothing is known of these ports, and that nobody has been asked about. */
  missing(addresses: readonly string[], end: number): Promise<MissingPeriod[]>;
  /** Puts in what somebody has told about a time afterwards, where nothing is known. */
  fill(address: string, told: ToldHistory): Promise<void>;
  /** Forgets what somebody has been asked about. */
  askAgain(): Promise<void>;
  size(): Promise<HistorySize>;
  /** How much there is of each port. It can take a while when there is much, and saving and reading go on meanwhile. */
  sizes(): Promise<PortSize[]>;
  /** Everything is saved when it is finished. Nothing else can be called afterwards. */
  close(): Promise<void>;
}

export interface HistoryKeeperOptions {
  /** The SQLite file. Without it, history is kept in memory. */
  file?: string;
  /** Those that have got another name since the file was made. Their history follows them. */
  renamedOwners?: RenamedOwners;
  /** Called with a text for a person when history cannot be saved, and with `undefined` when it can again. */
  onProblem(problem: string | undefined): void;
  /** Called each time history cannot be saved because the disk is full. */
  onDiskFull?(): void;
}

/** A question that gets an answer, before it has its number. */
type Asked = HistoryQuestion extends infer Question ? (Question extends { question: number } ? Omit<Question, "question"> : never) : never;

/** How long what is saved is collected, in milliseconds. A power failure can lose as much. */
const collectedFor = 250;

export function createHistoryKeeper({ file, renamedOwners, onProblem, onDiskFull }: HistoryKeeperOptions): HistoryKeeper {
  let collected: HistoryChange[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let worker: Worker | undefined;
  let storage: HistoryStorage | undefined;
  let lastQuestion = 0;
  let closing: Promise<void> | undefined;
  const waiting = new Map<number, PromiseWithResolvers<unknown>>();
  let problem: string | undefined;

  function setProblem(next: string | undefined) {
    if (next === problem) return;
    problem = next;
    onProblem(next);
  }

  function startThread(file: string): Worker {
    const started = new Worker(new URL("./history-thread.ts", import.meta.url).href);
    started.postMessage({ op: "open", file, renamedOwners } satisfies HistoryQuestion);
    started.onmessage = ({ data }: MessageEvent<HistoryAnswer>) => {
      if (data.op === "problem") {
        if (data.isDiskFull) onDiskFull?.();
        return setProblem(data.problem);
      }
      const asked = waiting.get(data.question);
      waiting.delete(data.question);
      if (data.error === undefined) asked?.resolve(data.data);
      else asked?.reject(new F1Error("failed", data.error));
    };
    started.onerror = ({ message }) => {
      setProblem(`History cannot be saved: ${message}`);
      for (const { reject } of waiting.values()) reject(new F1Error("failed", `History has stopped: ${message}`));
      waiting.clear();
    };
    return started;
  }

  /** Hands over what has been collected. */
  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (collected.length === 0) return;
    const changes = collected;
    collected = [];
    if (file === undefined) (storage ??= openHistoryStorage()).save(changes);
    else (worker ??= startThread(file)).postMessage({ op: "save", changes } satisfies HistoryQuestion);
  }

  /** Asks the thread, or does it here when there is no file. */
  function ask<Result>(question: Asked, here: (storage: HistoryStorage) => Result): Promise<Result> {
    flush();
    if (file === undefined) return Promise.try(() => here((storage ??= openHistoryStorage())));
    worker ??= startThread(file);
    const asked = Promise.withResolvers<unknown>();
    waiting.set(++lastQuestion, asked);
    worker.postMessage({ ...question, question: lastQuestion } satisfies HistoryQuestion);
    return asked.promise as Promise<Result>;
  }

  async function close() {
    if (collected.length === 0 && worker === undefined && storage === undefined) return;
    // If it fails, there is nothing left to save it with.
    await ask({ op: "close" }, (storage) => storage.close(Date.now())).catch((error: Error) => setProblem(error.message));
    worker?.terminate();
  }

  return {
    save(change) {
      if (closing) return;
      collected.push(change);
      timer ??= setTimeout(flush, collectedFor);
    },
    read: (address, request) => ask({ op: "read", address, request }, (storage) => storage.read(address, request, Date.now())),
    remove: (target) => ask({ op: "remove", target }, (storage) => storage.remove(target, Date.now())),
    missing: (addresses, end) => ask({ op: "missing", addresses, end }, (storage) => storage.missing(addresses, end, Date.now())),
    fill: (address, told) => ask({ op: "fill", address, told }, (storage) => storage.fill(address, told)),
    askAgain: () => ask({ op: "askAgain" }, (storage) => storage.askAgain()),
    size: () => ask({ op: "size" }, (storage) => storage.size()),
    sizes: () => ask({ op: "sizes" }, (storage) => storage.sizes(Date.now())!),
    close: () => (closing ??= close()),
  };
}
