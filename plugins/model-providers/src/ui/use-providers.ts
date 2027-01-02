import { computed, ref, type ComputedRef } from "vue";
import type { LiveObject } from "@f1/sdk";
import { useAccessTo, useF1 } from "@f1/sdk/vue";
import { proxyId } from "@f1/model-providers-sdk/connection";
import { modelProviderType } from "@f1/model-providers-sdk/models";

/** A model provider as the page shows it. */
export interface ShownProvider {
  readonly id: string;
  /** What `selected` has for it. */
  readonly key: string;
  readonly name: string;
  readonly address?: string;
  readonly isOn: boolean;
  readonly isUsedUnchosen: boolean;
  /** `undefined` until it has been asked. */
  readonly isReachable?: boolean;
  readonly models: readonly string[];
  readonly problems: readonly string[];
}

/** The model providers in their order, for a component, and what this browser may do with them. */
export function useProviders(): { readonly providers: ComputedRef<readonly ShownProvider[]>; readonly canChange: ComputedRef<boolean>; setOrder(order: readonly string[]): Promise<unknown> } {
  const f1 = useF1();
  const objects = f1.subscribe({ type: modelProviderType }, ["config", "outputs"]);
  const order = f1.subscribe(`${proxyId}:outputs.order.value`);
  const access = useAccessTo(f1, proxyId);
  const placeOf = (id: string) => {
    const place = ((order.data as readonly string[] | undefined) ?? []).indexOf(id);
    return place < 0 ? Infinity : place;
  };
  return {
    providers: computed(() => (Object.values(objects.data) as unknown as LiveObject[]).map(shown).sort((first, second) => placeOf(first.id) - placeOf(second.id) || first.name.localeCompare(second.name))),
    canChange: computed(() => access.allows("administer")),
    setOrder: (wanted) => f1.call(`${proxyId}:calls.setOrder`, { order: [...wanted] }),
  };
}

function shown({ id, name, config, outputs }: LiveObject): ShownProvider {
  return {
    id, key: id.slice(id.indexOf("/") + 1), name: name ?? id, address: config?.address as string | undefined,
    isOn: config?.isOn !== false, isUsedUnchosen: config?.isUsedUnchosen === true,
    isReachable: outputs.isReachable?.value as boolean | undefined,
    models: (outputs.models?.value ?? []) as readonly string[],
    problems: (outputs.error?.value ?? []) as readonly string[],
  };
}

/** Does something and remembers why it failed. */
export function useAsking() {
  const isBusy = ref(false);
  const problem = ref("");
  return {
    isBusy,
    problem,
    async ask(act: () => Promise<unknown>) {
      isBusy.value = true;
      problem.value = "";
      try {
        await act();
      } catch (error) {
        problem.value = (error as Error).message;
      } finally {
        isBusy.value = false;
      }
    },
  };
}
