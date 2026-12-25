import { ref, watch, type Ref } from "vue";

/** Something about the page that this browser remembers, such as which groups are open. It is lost without harm, such as in a private window. */
export function useRemembered<Value>(name: string, usual: Value): Ref<Value> {
  const key = `f1.flow.${name}`;
  const value = ref(usual) as Ref<Value>;
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null) value.value = JSON.parse(saved) as Value;
  } catch {
    // It is not allowed here, or has been changed by somebody.
  }
  watch(
    value,
    (now) => {
      try {
        localStorage.setItem(key, JSON.stringify(now ?? null));
      } catch {
        // It works until the page is loaded again.
      }
    },
    { deep: true },
  );
  return value;
}
