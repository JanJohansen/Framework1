import { computed, ref, shallowReactive, watch, type ComputedRef } from "vue";
import type { Scope } from "@f1/sdk";
import type { PluginUi } from "@f1/sdk/vue";

/** The UI of a plugin that has been loaded. `id` is that of the object of the plugin. */
export interface LoadedUi {
  readonly id: string;
  readonly ui: PluginUi;
}

export interface PluginUis {
  readonly uis: ComputedRef<LoadedUi[]>;
  /** Whether there is nothing left to wait for. */
  readonly isLoaded: ComputedRef<boolean>;
}

/**
 * The UIs of the installed plugins, which are found with an ordinary query. Each is loaded once, when its plugin
 * appears, and is gone when the plugin is. Call it in `setup`, with what `useF1` returned.
 */
export function usePluginUis(f1: Scope): PluginUis {
  const plugins = f1.subscribe({ type: "plugin@1" }, ["outputs.ui"]);
  const isKnown = ref(false);
  /** `undefined` while it is being loaded, and `null` if that failed. */
  const loaded = shallowReactive(new Map<string, PluginUi | null | undefined>());

  const addresses = computed(() =>
    Object.values(plugins.data).flatMap(({ id, outputs }) => {
      const address = outputs.ui?.value;
      return typeof address === "string" ? [{ id, address }] : [];
    }),
  );

  async function load(id: string, address: string) {
    loaded.set(id, undefined);
    try {
      const module: { default: PluginUi } = await import(/* @vite-ignore */ address);
      loaded.set(id, module.default);
    } catch (error) {
      loaded.set(id, null);
      console.error(`The UI of ${id} could not be loaded:`, error);
    }
  }

  watch(
    addresses,
    (found) => {
      for (const { id, address } of found) if (!loaded.has(id)) void load(id, address);
    },
    { immediate: true },
  );
  plugins.ready.then(() => (isKnown.value = true));

  return {
    uis: computed(() =>
      addresses.value.flatMap(({ id }) => {
        const ui = loaded.get(id);
        return ui ? [{ id, ui }] : [];
      }),
    ),
    isLoaded: computed(() => isKnown.value && addresses.value.every(({ id }) => loaded.get(id) !== undefined)),
  };
}
