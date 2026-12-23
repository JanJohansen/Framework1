import { ref } from "vue";
import type { CallArguments } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";

/**
 * Makes calls on one object, for the place on the page that shows it. `problem` is why the latest one was refused. Nothing has to be
 * disabled while a call is under way, since each asks for something definite, and asking twice does no harm. Call it in `setup`.
 */
export function useCalls(id: () => string) {
  const f1 = useF1();
  const problem = ref<string>();

  /** What comes of it is seen in the object, so there is nothing to return. */
  async function call(name: string, given?: CallArguments) {
    problem.value = undefined;
    try {
      await f1.call(`${id()}:calls.${name}`, given);
    } catch (error) {
      problem.value = error instanceof Error ? error.message : String(error);
    }
  }

  return { call, problem };
}
