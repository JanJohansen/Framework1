import { ref, watch, type Ref } from "vue";

/**
 * A choice that this browser remembers, such as whether the names in the navigation are shown. `usual` is what it is until the user has chosen.
 * `place` is the plugin that it is about, if it is not about the page.
 * If the browser refuses to save, the choice lasts until the page is closed. Call it in `setup`.
 */
export function useRemembered<Value extends string | boolean | number | readonly string[]>(name: string, usual: Value, place = "page"): Ref<Value> {
  const key = `f1.${place}.${name}`;
  const choice = ref(usual) as Ref<Value>;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (typeof saved === typeof usual && Array.isArray(saved) === Array.isArray(usual)) choice.value = saved as Value;
  } catch {}
  watch(choice, (value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  });
  return choice;
}
