import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import { useF1 } from "@f1/sdk/vue";
import type { EntriesFound, EntriesWanted, LoggedEntry } from "../types/own-types.ts";

/** A part of the log, which stays up to date. */
export interface ShownEntries {
  /** The oldest first. */
  readonly entries: Readonly<Ref<readonly LoggedEntry[]>>;
  readonly hasEarlier: Readonly<Ref<boolean>>;
  readonly isLoaded: Readonly<Ref<boolean>>;
  readonly problem: Readonly<Ref<string | undefined>>;
  readEarlier(): Promise<void>;
}

/** Entries of the log for a component: the latest that match, and then each new one. Give a function, since what is wanted can change. */
export function useEntries(wanted: () => Pick<EntriesWanted, "agent" | "session" | "task" | "limit">): ShownEntries {
  const f1 = useF1();
  const byPosition = shallowRef<ReadonlyMap<number, LoggedEntry>>(new Map());
  const hasEarlier = ref(false);
  const isLoaded = ref(false);
  const problem = ref<string>();
  let reading = 0;

  const matches = (entry: LoggedEntry) => {
    const { agent, session, task } = wanted();
    return (agent === undefined || entry.agent === agent) && (session === undefined || entry.session === session) && (task === undefined || entry.task === task);
  };
  function add(entries: readonly LoggedEntry[]) {
    const next = new Map(byPosition.value);
    // What was read can be older than what has been told meanwhile.
    for (const entry of entries) if (!(next.get(entry.position)?.number! > entry.number)) next.set(entry.position, entry);
    byPosition.value = next;
  }
  async function read(before?: number) {
    const number = ++reading;
    try {
      const found = (await f1.call("orchestrator/log:calls.read", { ...wanted(), ...(before !== undefined && { before }) })) as EntriesFound;
      if (number !== reading) return;
      add(found.entries);
      hasEarlier.value = found.hasEarlier;
      isLoaded.value = true;
      problem.value = undefined;
    } catch (error) {
      if (number === reading) problem.value = (error as Error).message;
    }
  }

  // New ones can come before the answer, so they are listened to first.
  f1.subscribe("orchestrator/log:outputs.entry").onEvent(({ data }) => {
    if (matches(data as LoggedEntry)) add([data as LoggedEntry]);
  });
  const isThere = f1.subscribe("orchestrator/log:online");
  watch([() => JSON.stringify(wanted()), () => isThere.data === true && f1.connection === "connected"], ([now, canRead], [before]) => {
    if (now !== before) {
      byPosition.value = new Map();
      isLoaded.value = false;
    }
    if (canRead) void read();
  }, { immediate: true });
  onScopeDispose(() => reading++);

  const entries = computed(() => [...byPosition.value.values()].sort((first, second) => first.position - second.position));
  return { entries, hasEarlier, isLoaded, problem, readEarlier: () => read(entries.value[0]?.position) };
}
