import { computed, reactive, watch } from "vue";
import type { LiveObject } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { useAsking } from "./use-asking.ts";

/**
 * The inputs of an object, for controls. A control shows what it is given, so it has to get what the user asked for until the object has it, or
 * until it is refused. Without that, it would go on showing a value that nobody took. Call it in `setup`.
 */
export function useInputs(id: string, object: () => LiveObject | undefined) {
  const f1 = useF1();
  const { failure, ask } = useAsking();
  /** What has been asked for, by the name of the input. */
  const asked = reactive<Record<string, unknown>>({});
  const outputOf = (name: string) => object()?.outputs[name]?.value;

  /** What the owner says is wrong. A text about an input begins with its name. */
  const errors = computed(() => (outputOf("error") as string[] | undefined) ?? []);
  /** What the object says about the input: its value now, and what is wrong. */
  const answerOf = (name: string) => {
    const isRefused = errors.value.some((error) => error.startsWith(`${name}: `));
    // The time, since the same text can come again.
    return JSON.stringify([outputOf(name), isRefused && object()?.outputs.error?.ts]);
  };
  /** The answers from before the question. */
  const before = new Map<string, string>();
  // Whatever the answer is, it is what counts from then on.
  watch(object, () => {
    for (const name of Object.keys(asked)) if (answerOf(name) !== before.get(name)) delete asked[name];
  });

  return {
    /** Why it could not be asked, or else what the owner says is wrong. */
    problems: computed(() => (failure.value ? [failure.value] : errors.value)),
    valueOf: (name: string) => (Object.hasOwn(asked, name) ? asked[name] : outputOf(name)),
    async set(name: string, value: unknown) {
      before.set(name, answerOf(name));
      asked[name] = value;
      await ask(() => f1.patch(id, { inputs: { [name]: { value } } }));
      if (failure.value !== "" || outputOf(name) === value) delete asked[name];
    },
  };
}
