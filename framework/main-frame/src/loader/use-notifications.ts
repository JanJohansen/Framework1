import { computed, reactive, shallowReactive, watch } from "vue";
import { isForRole, isHigher, levelOf, notification, type LiveObject, type Subscription } from "@f1/sdk";
import { useF1, type Notifications, type ShownNotification } from "@f1/sdk/vue";

/**
 * Subscribes to the current notifications. One that comes while the page is open gets a popup, and so does what is there already when the page is opened, except what goes away
 * by itself. Call it once, in `setup` of the page.
 */
export function useNotifications(): Notifications {
  const f1 = useF1();
  const found = f1.subscribe({ type: notification }, ["outputs"]);
  const me = f1.subscribe(`client/${f1.name}`) as Subscription<LiveObject | undefined>;
  const isAdministrator = computed(() => me.data?.outputs?.administrator?.value === true);

  const current = computed(() =>
    Object.values(found.data)
      .flatMap(({ id, outputs }): ShownNotification[] => {
        const { title, text, level, to, sourceName, leadsTo, startedAt, endedAt } = outputs as Record<string, { value?: unknown } | undefined>;
        if (!isForRole((to?.value ?? []) as string[], isAdministrator.value)) return [];
        return [{ id, title: title?.value as string, text: text?.value as string | undefined, level: levelOf(level?.value), sourceName: sourceName?.value as string, leadsTo: leadsTo?.value as string | undefined, startedAt: startedAt?.value as number, endedAt: endedAt?.value as number | undefined }];
      })
      .sort((first, second) => Number(isHigher(second.level.value, first.level.value)) - Number(isHigher(first.level.value, second.level.value)) || second.startedAt - first.startedAt),
  );

  /** The level that each had when it was last seen, since one that becomes more serious gets a popup again. */
  const seen = new Map<string, string>();
  const withPopup = shallowReactive(new Set<string>());
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const refusals = reactive<Record<string, string>>({});
  let isFirst = true;

  function goLater(id: string) {
    const popupFor = current.value.find((each) => each.id === id)?.level.popupFor;
    clearTimeout(timers.get(id));
    if (popupFor !== undefined) timers.set(id, setTimeout(() => withPopup.delete(id), popupFor));
  }

  function look() {
    const now = current.value;
    for (const { id, level } of now) {
      const before = seen.get(id);
      seen.set(id, level.value);
      if (before !== undefined && !isHigher(level.value, before)) continue;
      if (isFirst && level.popupFor !== undefined) continue;
      withPopup.add(id);
      goLater(id);
    }
    const ids = new Set(now.map(({ id }) => id));
    for (const id of [...seen.keys()]) {
      if (ids.has(id)) continue;
      seen.delete(id);
      withPopup.delete(id);
      delete refusals[id];
      clearTimeout(timers.get(id));
      timers.delete(id);
    }
  }
  // What is there from before is known when both have arrived.
  void Promise.all([found.ready, me.ready]).then(
    () => {
      look();
      isFirst = false;
      watch(current, look);
    },
    () => {},
  );

  const popups = computed(() => current.value.filter(({ id }) => withPopup.has(id)));
  return {
    get current() {
      return current.value;
    },
    get popups() {
      return popups.value;
    },
    refusals,
    async close(id) {
      delete refusals[id];
      try {
        await f1.call("f1/notifications:calls.close", { id });
      } catch (error) {
        refusals[id] = error instanceof Error ? error.message : String(error);
      }
    },
    hold(id, isHeld) {
      if (isHeld) clearTimeout(timers.get(id));
      else if (withPopup.has(id)) goLater(id);
    },
  };
}
