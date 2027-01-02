import { ref, type Ref } from "vue";

/** What a button does: `run` does it, `isBusy` is true meanwhile, and `problem` says why it failed. */
export interface Action {
  readonly isBusy: Readonly<Ref<boolean>>;
  readonly problem: Readonly<Ref<string | undefined>>;
  /** Returns whether it went well. */
  run(act: () => Promise<unknown>): Promise<boolean>;
}

export function useAction(): Action {
  const isBusy = ref(false);
  const problem = ref<string>();
  return {
    isBusy,
    problem,
    async run(act) {
      isBusy.value = true;
      problem.value = undefined;
      try {
        await act();
        return true;
      } catch (error) {
        problem.value = (error as Error).message;
        return false;
      } finally {
        isBusy.value = false;
      }
    },
  };
}
