import type { LiveObject, Subscription } from "@f1/sdk";
import { useF1 } from "@f1/sdk/vue";
import { catalog, type ModelTask } from "../types/catalog.ts";
import { speechModel } from "../types/index.ts";

/**
 * Tells what is being waited for while a model works: that it is loaded first, which can take half a minute, or what it does. Call it in `setup`, and what it returns
 * in the template, with the model that is used or else with the task.
 */
export function useLoading(): (which: { model?: string; task: ModelTask }, working: string) => string {
  const f1 = useF1();
  const states = f1.subscribe({ type: speechModel }, ["outputs.state"]) as unknown as Subscription<Record<string, LiveObject> | undefined>;
  return ({ model, task }, working) => {
    const loading = catalog.find((each) => each.task === task && (model === undefined || each.id === model) && states.data?.[`speech/${each.id}`]?.outputs?.state?.value === "loading");
    return loading ? `Loading ${loading.title}` : working;
  };
}
