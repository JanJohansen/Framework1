import { shallowReactive } from "vue";
import { F1Error, labelOf, type Described } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import type { OutputFacts } from "./drawing.ts";

/** What is said of the outputs of some objects. Each object is asked about once, when somebody first wants to know. Call it in `setup`. */
export function useDescriptions() {
  const f1 = useF1();
  /** `null` for an object that is gone. */
  const described = shallowReactive(new Map<string, Described | null>());
  const asked = new Set<string>();

  function ask(id: string) {
    if (asked.has(id)) return;
    asked.add(id);
    f1.describe(id).then(
      (found) => described.set(id, found),
      (error: unknown) => {
        // Without contact, nobody knows, so it is asked again the next time.
        if (error instanceof F1Error && error.code === "not-found") described.set(id, null);
        else asked.delete(id);
      },
    );
  }

  return {
    ask,
    /** `undefined` until it is known. */
    of: (id: string) => described.get(id),
    /** What can be said at once: the name in the description, or one made from the ID. */
    factsOf(id: string, output: string): OutputFacts {
      const definition = described.get(id)?.outputs[output];
      return { label: definition?.name ?? labelOf(output), isEvent: definition?.portType === "event", valueType: definition?.valueType };
    },
  };
}
export type Descriptions = ReturnType<typeof useDescriptions>;
