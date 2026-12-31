import { ref, watch, type Ref } from "vue";

/**
 * What this browser remembers, the same in all its tabs. If the browser refuses to save, it lasts until the page is closed. It is made once for the page, and not in a
 * component.
 */
export function rememberedInBrowser<Value extends object>(name: string, usual: Value): Ref<Value> {
  const key = `f1.speech.${name}`;
  const read = (text: string | null): Value => {
    try {
      return { ...usual, ...JSON.parse(text ?? "{}") };
    } catch {
      return usual;
    }
  };
  let first: string | null = null;
  try {
    first = localStorage.getItem(key);
  } catch {}
  const value = ref(read(first)) as Ref<Value>;
  addEventListener("storage", (event) => {
    if (event.key === key) value.value = read(event.newValue);
  });
  watch(value, (now) => {
    try {
      localStorage.setItem(key, JSON.stringify(now));
    } catch {}
  }, { deep: true, flush: "sync" });
  return value;
}
