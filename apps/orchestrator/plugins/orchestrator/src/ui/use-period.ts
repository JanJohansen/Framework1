import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import { briefOf, type BriefEntry, type EntriesWanted, type LoggedEntry, type PeriodFound } from "../types/own-types.ts";
import type { ShownType } from "./address.ts";
import type { TimeWindow } from "./time-window.ts";

export interface ShownPeriod {
  /** The oldest first. */
  readonly entries: Readonly<Ref<readonly BriefEntry[]>>;
  /** There are more in the period than can be shown. */
  readonly hasMore: Readonly<Ref<boolean>>;
  readonly problem: Readonly<Ref<string | undefined>>;
}

/** So long the mouse can be still before more is read, in milliseconds. */
const settlesAfter = 120;

/**
 * The entries of the period that a time line shows, for a component. Only that part of the log is read, with a little on each side, and it is read again when something else is wanted. New entries
 * are added as they come. `task` leaves out what is about something else.
 */
export function usePeriod(window: () => TimeWindow, types: () => readonly ShownType[], task: () => string | undefined = () => undefined): ShownPeriod {
  const f1 = useF1();
  const found = shallowRef<ReadonlyMap<number, BriefEntry>>(new Map());
  const hasMore = ref(false);
  const problem = ref<string>();
  /** What has been read, or is being read. */
  let has: (TimeWindow & { key: string }) | undefined;
  /** What has been told since the last question was sent, which the answer may not have. */
  let since: BriefEntry[] = [];
  let number = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;

  const keyNow = () => JSON.stringify([types(), task()]);
  const matches = (entry: BriefEntry) => types().includes(entry.type) && (task() === undefined || entry.task === task());
  function merged(entries: readonly BriefEntry[], into = new Map<number, BriefEntry>()) {
    for (const entry of entries) if (!(into.get(entry.position)?.number! > entry.number)) into.set(entry.position, entry);
    return into;
  }

  async function read() {
    const { from, to } = window();
    const length = to - from;
    const key = keyNow();
    has = { from: from - length / 2, to: to + length / 2, key };
    since = [];
    const asked = ++number;
    const wanted: EntriesWanted = { from: has.from, to: has.to, types: [...types()], ...(task() !== undefined && { task: task()! }) };
    try {
      const { entries, hasEarlier } = (await f1.call("orchestrator/log:calls.readBrief", { ...wanted })) as PeriodFound;
      if (asked !== number) return;
      found.value = merged(since, merged(entries));
      hasMore.value = hasEarlier;
      problem.value = undefined;
    } catch (error) {
      if (asked !== number) return;
      has = undefined;
      problem.value = (error as Error).message;
    }
  }

  f1.subscribe("orchestrator/log:outputs.entry").onEvent(({ data }) => {
    const entry = briefOf(data as LoggedEntry);
    if (!matches(entry)) return;
    since.push(entry);
    found.value = merged([entry], new Map(found.value));
  });

  const isThere = f1.subscribe("orchestrator/log:online");
  const canRead = computed(() => isThere.data === true && f1.connection === "connected");
  watch(canRead, () => (has = undefined));
  watch([window, keyNow, canRead], () => {
    if (!canRead.value) return;
    const { from, to } = window();
    // What comes after now is told by itself.
    if (has && has.key === keyNow() && from >= has.from && (to <= has.to || has.to >= Date.now() - (to - from)) && !(hasMore.value && to - from < (has.to - has.from) / 4)) return;
    clearTimeout(waiting);
    waiting = setTimeout(read, has ? settlesAfter : 0);
  }, { immediate: true });
  onScopeDispose(() => {
    clearTimeout(waiting);
    number++;
  });

  return { entries: computed(() => [...found.value.values()].filter(matches).sort((first, second) => first.position - second.position)), hasMore, problem };
}
