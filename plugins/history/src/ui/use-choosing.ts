import { ref } from "vue";
import { useF1 } from "@f1/sdk/vue";

/** Carries out what an administrator asks for about recording, one thing at a time. `failure` is why the latest was refused. Call it in `setup`. */
export function useChoosing() {
  const f1 = useF1();
  const failure = ref("");
  const isBusy = ref(false);

  async function carryOut(work: () => Promise<unknown>) {
    failure.value = "";
    isBusy.value = true;
    try {
      await work();
    } catch (error) {
      failure.value = error instanceof Error ? error.message : String(error);
    } finally {
      isBusy.value = false;
    }
  }

  return {
    failure,
    isBusy,
    /** `port` is `all`, or the address of an output in the object, such as `outputs.on`. `null` takes the choice away. */
    choose: (id: string, port: string, isRecorded: boolean | null) => carryOut(() => f1.patch(id, { recording: { [port]: isRecorded } })),
    /** Deletes what has been recorded of an object, or of one output of it. */
    remove: (target: string) => carryOut(() => f1.call("f1/history:calls.delete", { target })),
    /** Asks the plugins once more for the history that F1 does not have. */
    fetchAgain: () => carryOut(() => f1.call("f1/history:calls.fetchAgain", {})),
  };
}
