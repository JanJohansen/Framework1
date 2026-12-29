import { ref } from "vue";

/** Asks an object for something, and keeps the reason when it cannot be done, so that it can be shown. */
export function useAsking() {
  const failure = ref("");
  const isAsking = ref(false);
  async function ask(asking: () => Promise<unknown>) {
    failure.value = "";
    isAsking.value = true;
    try {
      await asking();
    } catch (error) {
      failure.value = error instanceof Error ? error.message : String(error);
    } finally {
      isAsking.value = false;
    }
  }
  return { failure, isAsking, ask };
}
