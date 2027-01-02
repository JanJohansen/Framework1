import { isHigher, severityOf, notificationSeverities, type NotificationGiven, type ObjectDefinition } from "@f1/sdk";
import type { Settings } from "../types/block-types.ts";
import type { NodeF1 } from "./node-f1.ts";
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
  /** What the node can find in F1, and tell people. */
  readonly f1: NodeF1;
}

/** What a block does when something arrives. Most have nothing to clean up, since the whole thread ends when the flow does. */
export interface Behaviour {
  /** The value is in `inputs` already. `before` is what the input had before it. */
  input?(name: string, value: unknown, before: unknown): unknown;
  call?(name: string, given: Readonly<Record<string, unknown>>): unknown;
  /** The flow is about to stop. */
  cleanup?(): unknown;
}

/** In milliseconds. How long a button is pressed when nobody holds it, so that everything that is linked to it notices. */
const shortPress = 200;

/** The most characters that F1 takes as the text of a notification. */
const longestText = 2000;

/**
 * What the built-in blocks do, by the names of their types in `block-types.ts`. Each function starts a block, with the values that it had before, and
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

  "flow.button@2"({ set, emit, setTimeout }) {
    let isHeld = false;
    let ending: ReturnType<typeof setTimeout> | undefined;
    const press = () => {
      clearTimeout(ending);
      set("pressed", true);
      emit("clicked", true);
    };
    // Whoever held it when the flow stopped cannot let go of it any more.
    set("pressed", false);
    return {
      input(_, value) {
        if (value === isHeld) return;
        isHeld = value === true;
        if (isHeld) return press();
        clearTimeout(ending);
        set("pressed", false);
      },
      call() {
        press();
        ending = setTimeout(() => set("pressed", isHeld), shortPress);
      },
    };
  },

  "flow.slider@1"({ settings, inputs, outputs, set }) {
    if (outputs.value === undefined) set("value", inputs.value ?? settings.min);
    return { input: (_, value) => set("value", value) };
  },

  // Whoever looks at it reads what is linked to it.
  "flow.graph@1": () => ({}),

  "flow.video@1": () => ({}),

  // The engine keeps the lines, since they stay when the thread ends. See `kept-lines.ts`.
  "flow.log@1": () => ({}),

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

  "flow.send-notification@1"({ settings, inputs, emit, f1 }) {
    const { title, text, level, to } = settings as { title: string; text: string; level: NotificationGiven["level"]; to: string };
    const errors = () => (inputs.errors as readonly string[] | undefined) ?? [];
    const isActive = () => inputs.active === true || errors().length > 0;
    const given = () => ({ title, text: errors().length > 0 ? errors().join("\n").slice(0, longestText) : ((inputs.text as string | undefined) ?? text), level, to: [to === "administrators" ? "role:administrator" : to === "developers" ? "role:developer" : "role:everybody"] as const });
    const watched = new Set<string>();
    /** Tells when somebody has closed it. One that ends by itself is gone too, but only an alarm waits for somebody then. */
    async function watch(id: string | null, isOnce: boolean) {
      if (id === null || watched.has(id)) return;
      watched.add(id);
      const notification = f1.subscribe({ id });
      notification.onChange(() => {
        // The first change has nothing in it when somebody closed it before this subscription was there.
        if (notification.data[id] !== undefined) return;
        notification.cancel();
        watched.delete(id);
        if (isOnce || isActive() || severityOf(level).mustBeAcknowledged) emit("closed", true);
      });
      await notification.ready;
    }
    const update = async () => (isActive() ? watch(await f1.show({ key: "active", ...given() }), false) : f1.end("active"));
    if (inputs.active !== undefined || inputs.errors !== undefined) void f1.run(update);
    return {
      input: (name) => (name === "active" || name === "errors" || isActive() ? update() : undefined),
      call: async () => watch(await f1.show(given()), true),
    };
  },

  "flow.notifications@1"({ settings, outputs, set, emit, f1 }) {
    const from = (settings.from as string).trim().toLowerCase();
    const current = new Map<string, Record<string, unknown>>();
    const show = () => {
      const list = [...current.values()].sort((first, second) => (second.startedAt as number) - (first.startedAt as number));
      if (Bun.deepEquals(list, outputs.list)) return;
      set("list", list);
      for (const { value, several } of notificationSeverities) set(several, list.filter(({ level }) => severityOf(level).value === value).length);
    };
    let isReady = false;
    let willShow = false;
    // Several often change in the same moment.
    const showSoon = () => {
      if (!isReady || willShow) return;
      willShow = true;
      queueMicrotask(() => {
        willShow = false;
        show();
      });
    };
    const notifications = f1.subscribe({ type: "notification@1" }, ["outputs"]);
    notifications.onChange((patch: object) => {
      for (const id of Object.keys(patch)) {
        const found = notifications.data[id]?.outputs as Record<string, { value?: unknown }> | undefined;
        if (!found) {
          if (current.delete(id)) showSoon();
          continue;
        }
        const values = Object.fromEntries(Object.entries(found).flatMap(([name, { value }]) => (name === "error" || value === undefined ? [] : [[name, value]])));
        if (from !== "" && String(values.sourceName).toLowerCase() !== from) continue;
        const before = current.get(id);
        current.set(id, { id, ...values });
        showSoon();
        // Those that were there when the flow started are not new.
        if (isReady && (!before || isHigher(values.level, before.level))) emit(`${severityOf(values.level).one}Arrived`, values.title);
      }
    });
    void f1.run(async () => {
      await notifications.ready;
      isReady = true;
      show();
    });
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
