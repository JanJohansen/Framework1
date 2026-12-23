import { computed, ref, shallowReactive, watch, type ComputedRef } from "vue";
import type { Scope } from "@f1/sdk";
import type { PluginUi } from "@f1/sdk/vue";

/** A plugin that has UI. It has either been loaded, or `problem` says why not. */
export interface LoadedUi {
  /** That of the object of the plugin. */
  readonly id: string;
  /** What people call the plugin. */
  readonly title: string;
  readonly ui?: PluginUi;
  readonly problem?: string;
  /** Whether the plugin has got another UI since it was loaded here. The page keeps the one it has until it is loaded again. */
  readonly isOutdated: boolean;
}

export interface PluginUis {
  readonly uis: ComputedRef<LoadedUi[]>;
  /** Whether there is nothing left to wait for. */
  readonly isLoaded: ComputedRef<boolean>;
}

/** What has come from an address. While it is on its way, there is neither `ui` nor `problem`. */
interface Load {
  readonly address: string;
  readonly ui?: PluginUi;
  readonly problem?: string;
}

/**
 * The UIs of the installed plugins that are not disabled, which are found with an ordinary query. Each is loaded once, when its plugin
 * appears, and is gone when the plugin is, or when it is disabled. Call it in `setup`, with what `useF1` returned.
 */
export function usePluginUis(f1: Scope): PluginUis {
  const plugins = f1.subscribe({ type: "plugin@1" }, ["outputs.ui", "outputs.disabled"]);
  const isKnown = ref(false);
  const loads = shallowReactive(new Map<string, Load>());

  const found = computed(() =>
    Object.values(plugins.data).flatMap(({ id, name, outputs }) => {
      if (outputs.disabled?.value === true) return [];
      const address = outputs.ui?.value;
      return typeof address === "string" ? [{ id, title: name ?? id, address }] : [];
    }),
  );

  async function load(id: string, address: string) {
    loads.set(id, { address });
    let result: Load;
    try {
      const module: { default?: PluginUi } = await import(/* @vite-ignore */ address);
      if (!module.default) throw new Error("The entry point of its UI must export the result of definePluginUi as its default");
      result = { address, ui: module.default };
    } catch (error) {
      console.error(`The UI of ${id} could not be loaded:`, error);
      result = { address, problem: `The UI could not be loaded. ${error instanceof Error ? error.message : error}` };
    }
    // Another one can have been asked for in the meantime.
    if (loads.get(id)?.address === address) loads.set(id, result);
  }

  watch(
    found,
    (plugins) => {
      for (const { id, address } of plugins) {
        const last = loads.get(id);
        // One that did not work leaves nothing on the page that a new one could get in the way of.
        if (!last || (!last.ui && last.address !== address)) void load(id, address);
      }
    },
    { immediate: true },
  );
  plugins.ready.then(() => (isKnown.value = true));

  const isOnItsWay = (id: string) => !loads.get(id)?.ui && loads.get(id)?.problem === undefined;

  return {
    uis: computed(() =>
      found.value.flatMap(({ id, title, address }) => {
        if (isOnItsWay(id)) return [];
        const { ui, problem, address: loaded } = loads.get(id)!;
        return [{ id, title, ui, problem, isOutdated: loaded !== address }];
      }),
    ),
    isLoaded: computed(() => isKnown.value && !found.value.some(({ id }) => isOnItsWay(id))),
  };
}
