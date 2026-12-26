import { prefixOf, type PlainRecord } from "@f1/protocol";

/**
 * The on-demand outputs that F1 computes for its own objects, such as `_subscriptions` of a client. The hub owns
 * them, so nobody is asked: F1 computes one only while somebody subscribes to it, computes it again each second,
 * and sends it to those who subscribe only when it has changed. Nothing is saved.
 */
export interface OwnOnDemand {
  /**
   * Starts computing the outputs that are wanted now, and stops those that are not. The hub calls it whenever the
   * subscriptions to an object change.
   */
  review(id: string, wanted: ReadonlySet<string>): void;
  /** The latest value with its time, as an on-demand value is sent, while F1 computes it. `undefined` otherwise. */
  held(id: string, output: string): PlainRecord | undefined;
  /** Computes everything that is wanted now, and not first when the second has passed. */
  refresh(): void;
  /** Stops all computing. */
  stop(): void;
}

/** What F1 computes for an object, given its ID. */
export type Computation = (id: string) => unknown;

export interface OwnOnDemandOptions {
  /** What F1 computes, by the prefix of the object (the text before the slash of its ID), and then by the output. */
  computations: Readonly<Record<string, Readonly<Record<string, Computation>>>>;
  /** Tells those who subscribe to the output about a new value. */
  publish(id: string, output: string, value: PlainRecord): void;
  /** The time between two computations, which is also the least time between two values that are sent. */
  everyMs?: number;
  /** Called when somebody starts to follow an output that F1 computes, before its first value. Used to start counting what it needs. */
  started?(id: string, output: string): void;
  /** Called when nobody follows the output any longer. */
  stopped?(id: string, output: string): void;
}

interface Computing {
  readonly compute: Computation;
  /** What was computed last, as text, so that a value that has not changed is not sent again. */
  readonly text: string;
  /** The value with its time, in the form that an on-demand value has. */
  readonly held: PlainRecord;
}

/** Creates the computing of F1's own on-demand outputs. Nothing runs until something is wanted. */
export function createOwnOnDemand({ computations, publish, everyMs = 1000, started, stopped }: OwnOnDemandOptions): OwnOnDemand {
  /** What is computed now, by the ID of the object and then by the output. */
  const computing = new Map<string, Map<string, Computing>>();
  let timer: ReturnType<typeof setInterval> | undefined;
  /** Once stopped, nothing computes again, even if a message that was already on its way asks for it. */
  let isStopped = false;

  /** Computes the value, and returns `previous` if it is the same as what it was. */
  function computeAgain(id: string, previous: Computing | undefined, compute: Computation): Computing {
    const value = compute(id);
    const text = JSON.stringify(value) ?? "null";
    if (previous?.text === text) return previous;
    return { compute, text, held: { value, ts: Date.now() } };
  }

  function tick() {
    for (const [id, outputs] of computing) {
      for (const [output, entry] of outputs) {
        const next = computeAgain(id, entry, entry.compute);
        if (next === entry) continue;
        outputs.set(output, next);
        publish(id, output, next.held);
      }
    }
  }

  /** The timer runs only while something is computed, so that nothing keeps the hub busy when nobody asks. */
  function updateTimer() {
    if (computing.size > 0 && timer === undefined && !isStopped) timer = setInterval(tick, everyMs);
    if (computing.size === 0 && timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  return {
    review(id, wanted) {
      const outputs = computing.get(id) ?? new Map<string, Computing>();
      for (const output of [...outputs.keys()]) {
        if (wanted.has(output)) continue;
        outputs.delete(output);
        stopped?.(id, output);
      }
      for (const output of wanted) {
        const compute = computationOf(computations, id, output);
        if (compute === undefined || outputs.has(output)) continue;
        started?.(id, output);
        outputs.set(output, computeAgain(id, undefined, compute));
      }
      if (outputs.size > 0) computing.set(id, outputs);
      else computing.delete(id);
      updateTimer();
    },

    refresh: tick,

    held: (id, output) => computing.get(id)?.get(output)?.held,

    stop() {
      isStopped = true;
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
      computing.clear();
    },
  };
}

/** The computation for this output of an object, if F1 makes one. */
function computationOf(computations: OwnOnDemandOptions["computations"], id: string, output: string): Computation | undefined {
  const prefix = prefixOf(id);
  if (!Object.hasOwn(computations, prefix)) return undefined;
  const outputs = computations[prefix]!;
  return Object.hasOwn(outputs, output) ? outputs[output] : undefined;
}
