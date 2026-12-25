import type { ObjectDefinition } from "@f1/sdk";
import type { Settings } from "../types/block-types.ts";
import { isScheduled, untilNextMinute } from "./schedule.ts";

/** What a block can use while it runs. */
export interface NodeContext {
  readonly settings: Settings;
  /** Those that it has while it runs. A block with growing inputs has only the inputs that are used. */
  readonly ports: ObjectDefinition;
  /** The latest value of each input, which the thread keeps. */
  readonly inputs: Readonly<Record<string, unknown>>;
  /** What the outputs are now, which is also what they were before a restart. */
  readonly outputs: Readonly<Record<string, unknown>>;
  set(output: string, value: unknown): void;
  emit(event: string, data?: unknown): void;
  /** As the normal one, but an error in the function is an error of the block. */
  setTimeout(run: () => unknown, milliseconds: number): ReturnType<typeof setTimeout>;
}

/** What a block does when something arrives. Most have nothing to clean up, since the whole thread ends when the flow does. */
export interface Behaviour {
  /** The value is in `inputs` already. `before` is what the input had before it. */
  input?(name: string, value: unknown, before: unknown): unknown;
  call?(name: string, given: Readonly<Record<string, unknown>>): unknown;
  /** The flow is about to stop. */
  cleanup?(): unknown;
}

/**
 * What the ready-made blocks do, by the names of their types in `block-types.ts`. Each function starts a block, with the values that it had before, and
 * returns what happens later. Only a script is made elsewhere, in `script.ts`.
 */
export const behaviours: Readonly<Record<string, (context: NodeContext) => Behaviour>> = {
  "flow.toggle@1"({ outputs, set }) {
    if (outputs.on === undefined) set("on", false);
    return {
      input: (_, value) => set("on", value),
      call: (name) => set("on", name === "toggle" ? !outputs.on : name === "turnOn"),
    };
  },

  "flow.set-value@1": ({ settings, emit }) => ({ call: () => emit("sent", settings.value) }),

  "flow.compare@1"(context) {
    const { settings, inputs, emit } = context;
    const matches = (value: unknown) => comparisons[settings.how as string]!(value as number, settings.with as number);
    const update = followResult(context, () => (inputs.value === undefined ? undefined : matches(inputs.value)));
    return { input: update, call: (_, { value }) => (matches(value) ? emit("matched", true) : emit("notMatched", false)) };
  },

  "flow.and@1": (context) => combined(context, (inputs) => inputs.every(Boolean)),
  "flow.or@1": (context) => combined(context, (inputs) => inputs.some(Boolean)),

  "flow.delay@1"({ settings, inputs, outputs, set, setTimeout }) {
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const become = (value: boolean) => {
      clearTimeout(waiting);
      const milliseconds = (value ? settings.onAfter : settings.offAfter) as number;
      if (outputs.on === value) return;
      if (milliseconds === 0) set("on", value);
      else waiting = setTimeout(() => set("on", value), milliseconds);
    };
    if (outputs.on === undefined) set("on", false);
    // What was waiting when the flow ended begins again.
    become(inputs.on === true);
    return {
      input: (_, value) => become(value === true),
      call() {
        clearTimeout(waiting);
        set("on", true);
        if (inputs.on !== true) become(false);
      },
    };
  },

  "flow.button@1": ({ emit }) => ({ call: () => emit("pressed", true) }),

  "flow.slider@1"({ settings, inputs, outputs, set }) {
    if (outputs.value === undefined) set("value", inputs.value ?? settings.min);
    return { input: (_, value) => set("value", value) };
  },

  // Whoever looks at it reads what is linked to it.
  "flow.graph@1": () => ({}),

  "flow.schedule@1"({ settings, outputs, set, emit, setTimeout }) {
    // It looks at the clock each minute instead of waiting for the whole time, since the clock can be changed and the computer can sleep.
    const look = (isStart: boolean) => {
      const now = new Date();
      const isOn = isScheduled(settings, now);
      if (isOn !== outputs.on) {
        set("on", isOn);
        if (!isStart) emit(isOn ? "started" : "ended", isOn);
      }
      setTimeout(() => look(false), untilNextMinute(now));
    };
    look(true);
    return {};
  },
};

const comparisons: Readonly<Record<string, (value: unknown, other: unknown) => boolean>> = {
  equal: (value, other) => value === other,
  different: (value, other) => value !== other,
  above: (value, other) => (value as number) > (other as number),
  below: (value, other) => (value as number) < (other as number),
  atLeast: (value, other) => (value as number) >= (other as number),
  atMost: (value, other) => (value as number) <= (other as number),
};

/** And and Or. An input that has no value yet counts as false, and so does having none at all. */
function combined(context: NodeContext, isTrue: (inputs: readonly boolean[]) => boolean): Behaviour {
  const { settings, inputs, ports } = context;
  const names = Object.keys(ports.inputs ?? {});
  return { input: followResult(context, () => (names.length > 0 && isTrue(names.map((name) => inputs[name] === true))) !== settings.isOpposite) };
}

/**
 * Keeps the output `result` up to date, and returns what does it again. The events tell only about a change that is seen, and not about what the
 * result is when the flow starts, since that would start things each time F1 does.
 */
function followResult({ outputs, set, emit }: NodeContext, compute: () => boolean | undefined): () => void {
  const update = (isStart: boolean) => {
    const before = outputs.result;
    const result = compute();
    if (result === undefined || result === before) return;
    set("result", result);
    if (!isStart && before !== undefined) emit(result ? "becameTrue" : "becameFalse", result);
  };
  update(true);
  return () => update(false);
}
