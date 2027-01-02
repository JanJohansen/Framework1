import { computed, onScopeDispose, reactive, ref, shallowRef, watch } from "vue";
import { levelOfCall, type Described, type LiveObject, type Subscription } from "@f1/sdk";
import { useAccess, useF1 } from "@f1/sdk/vue";
import { portsOf } from "../types/ports.ts";

/** In milliseconds. When the owner has not answered by then, the control shows how the object is. */
const longestAnswer = 5000;

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** An object on a card: how it is, what it can do, and asking it for something. It is followed as long as the card is there. Call it in `setup`. */
export function useObject(id: string) {
  const f1 = useF1();
  const live = f1.subscribe(id) as Subscription<LiveObject | undefined>;
  const access = useAccess(f1);
  const isLoaded = ref(false);
  live.ready.then(() => (isLoaded.value = true), () => {});
  const described = shallowRef<Described>();
  watch(
    () => JSON.stringify([live.data?.type, live.data?.definition]),
    async (_now, _before, onCleanup) => {
      if (!live.data) return;
      let isLatest = true;
      onCleanup(() => (isLatest = false));
      const found = await f1.describe(id).catch(() => undefined);
      if (isLatest) described.value = found;
    },
    { immediate: true },
  );

  /** What has been asked for, by the name of the input, until the object has it or has refused it. The control would otherwise jump back in between. */
  const asked = reactive(new Map<string, unknown>());
  /** What the object said before it was asked. */
  const before = new Map<string, string>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const failure = ref("");
  const errors = computed(() => {
    const value = live.data?.outputs.error?.value;
    return Array.isArray(value) ? value.filter((error): error is string => typeof error === "string") : [];
  });
  function answerOf(name: string): string {
    const isRefused = errors.value.some((error) => error.startsWith(`${name}: `));
    // With the time, since the same text can come again.
    return JSON.stringify([live.data?.outputs[name]?.value, isRefused && live.data?.outputs.error?.ts]);
  }
  function forget(name: string) {
    asked.delete(name);
    clearTimeout(timers.get(name));
  }
  watch(
    () => live.data,
    () => {
      for (const name of [...asked.keys()]) if (answerOf(name) !== before.get(name)) forget(name);
    },
  );
  onScopeDispose(() => timers.forEach(clearTimeout));

  async function attempt(what: () => Promise<unknown>): Promise<boolean> {
    failure.value = "";
    try {
      await what();
      return true;
    } catch (error) {
      failure.value = messageOf(error);
      return false;
    }
  }

  return {
    object: computed(() => live.data),
    ports: computed(() => (described.value ? portsOf(described.value) : [])),
    isLoaded: computed(() => isLoaded.value && (live.data === undefined || described.value !== undefined)),
    isGone: computed(() => isLoaded.value && live.data === undefined),
    /** Why the role of this browser may not control it, if that is so. */
    whyNotUsed: computed(() => access.whyNotUsed(live.data)),
    mayRun: (call: string) => access.allows(live.data, levelOfCall(described.value?.calls[call])),
    /** Why the last thing could not be asked for, or else what the object itself says is wrong. */
    problems: computed(() => (failure.value ? [failure.value] : errors.value)),
    /** What the control of an input shows: what was asked for, or else how the object is. */
    valueOf(name: string): unknown {
      if (asked.has(name)) return asked.get(name);
      return live.data?.outputs[name]?.value ?? live.data?.inputs?.[name]?.value;
    },
    async set(name: string, value: unknown) {
      before.set(name, answerOf(name));
      forget(name);
      asked.set(name, value);
      timers.set(name, setTimeout(() => asked.delete(name), longestAnswer));
      if (!(await attempt(() => f1.patch(id, { inputs: { [name]: { value } } })))) forget(name);
    },
    run: (call: string) => attempt(() => f1.call(`${id}:calls.${call}`)),
  };
}
export type ShownObject = ReturnType<typeof useObject>;
