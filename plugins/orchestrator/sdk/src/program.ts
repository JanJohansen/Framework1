import type { Entry, ToolAnswer } from "./entries.ts";
import { linesIn, type Facts, type FromProgram, type ToProgram } from "./program-messages.ts";

export { linesIn, type Facts, type FromProgram, type ToProgram } from "./program-messages.ts";

/** What the program of a harness instance tells F1 with. */
export interface ToldBy {
  facts(facts: Facts): void;
  /** Begins an entry and tells about it. Change it, and give it to `end`. */
  begin(entry: Omit<Entry, "id" | "start">): Entry;
  end(entry: Entry): void;
  /** Something that takes no time, such as a message. */
  note(entry: Omit<Entry, "id" | "start">): Entry;
  /** What has been written so far of an answer. It is sent at most ten times a second. */
  writing(id: string, says: string, thoughts?: string): void;
  /** Lets F1 carry out one of its tools. */
  use(tool: string, given: Record<string, unknown>): Promise<ToolAnswer>;
}

/** What the program does with what it is told. `ended` is called when nobody listens any more, and must end everything that the program has started. */
export type Told = { [Op in Exclude<ToProgram["op"], "used">]: (message: Extract<ToProgram, { op: Op }>) => void } & { ended(): Promise<void> | void };

/**
 * The frame of the program of a harness instance. Give it a function that makes the harness, which gets what to tell F1 with, and returns what to do with each
 * message. The program ends when its input does, so that none is left behind, whatever has happened to the plugin.
 */
export async function runProgram(make: (tell: ToldBy) => Told): Promise<never> {
  const send = (message: FromProgram) => void process.stdout.write(`${JSON.stringify(message)}\n`);
  const uses = new Map<string, (answer: ToolAnswer) => void>();
  let writtenAt = 0;
  /** Tells what has been written since it was last told. It is done a little later, since the model can pause just then. */
  let untold: ReturnType<typeof setTimeout> | undefined;
  const forgetUntold = () => clearTimeout(untold);
  const tell: ToldBy = {
    facts: (facts) => send({ op: "facts", facts }),
    begin(given) {
      const entry: Entry = { ...given, id: crypto.randomUUID().slice(0, 8), start: Date.now() };
      send({ op: "entry", entry });
      return entry;
    },
    end(entry) {
      // All of it is in what ends.
      forgetUntold();
      entry.end = Date.now();
      send({ op: "entry", entry });
    },
    note(given) {
      const now = Date.now();
      const entry: Entry = { ...given, id: crypto.randomUUID().slice(0, 8), start: now, end: now };
      send({ op: "entry", entry });
      return entry;
    },
    writing(id, says, thoughts) {
      forgetUntold();
      const message: FromProgram = { op: "writing", writing: { id, says, ...(thoughts && { thoughts }) } };
      const tellNow = () => {
        writtenAt = Date.now();
        send(message);
      };
      const early = writtenAt + 100 - Date.now();
      if (early > 0) untold = setTimeout(tellNow, early);
      else tellNow();
    },
    use(tool, given) {
      const { promise, resolve } = Promise.withResolvers<ToolAnswer>();
      const use = crypto.randomUUID();
      uses.set(use, resolve);
      send({ op: "use", use, tool, given });
      return promise;
    },
  };
  const told = make(tell);
  for await (const line of linesIn(Bun.stdin.stream() as unknown as AsyncIterable<Uint8Array>)) {
    const message = JSON.parse(line) as ToProgram;
    if (message.op === "used") {
      uses.get(message.use)?.(message.answer);
      uses.delete(message.use);
    } else (told[message.op] as (message: ToProgram) => void)(message);
  }
  await told.ended();
  process.exit(0);
}
