import { computed, ref, shallowReactive, watch, type ComputedRef, type InjectionKey } from "vue";
import type { AccessedObject, Scope } from "@f1/sdk";
import type { AvailableFill, Offer, PluginUi } from "@f1/sdk/vue";
import { fillsOf, offersOf, valueRenderersOf } from "./plugin-fills.ts";
import type { AvailableValueRenderer } from "./value-types.ts";

/** A plugin that has UI. It has either been loaded, or `problem` says why not. */
export interface LoadedUi {
  /** What the plugin is called in the web address, and by the page. */
  readonly name: string;
  /** What people call the plugin. */
  readonly title: string;
  readonly ui?: PluginUi;
  /** What it shows in the templates of other plugins. */
  readonly fills: readonly AvailableFill[];
  /** What other plugins can use of it. */
  readonly offers: readonly Offer[];
  /** How it shows the values of its value types. */
  readonly valueRenderers: readonly AvailableValueRenderer[];
  readonly problem?: string;
  /** Whether the plugin has got another UI since it was loaded here. The page keeps the one it has until it is loaded again. */
  readonly isOutdated: boolean;
  /** The objects of its instances that are enabled, which the role of the browser has rules for. */
  readonly objects: readonly AccessedObject[];
}

export interface PluginUis {
  readonly uis: ComputedRef<LoadedUi[]>;
  /** Whether the plugin is installed, by one or more instances, also if it has no UI or is disabled. Only sure when `isLoaded`. */
  isInstalled(name: string): boolean;
  /** Whether there is nothing left to wait for. */
  readonly isLoaded: ComputedRef<boolean>;
}

/** Where `MainPage` puts them for `PluginPart`. A main frame never sees the components themselves. */
export const loadedUisKey: InjectionKey<ComputedRef<readonly LoadedUi[]>> = Symbol("loaded-uis");

/** What has come from an address. While it is on its way, there is neither `ui` nor `problem`. */
interface Load {
  readonly address: string;
  readonly ui?: PluginUi;
  readonly fills?: readonly AvailableFill[];
  readonly offers?: readonly Offer[];
  readonly valueRenderers?: readonly AvailableValueRenderer[];
  readonly problem?: string;
}

/**
 * The UIs of the installed plugins that are not disabled, which are found with an ordinary query. Each is loaded once, when its plugin
 * appears, and is gone when the plugin is, or when it is disabled. The instances of a plugin share its UI, which is there as long as one of them is enabled. Call it in `setup`, with what `useF1` returned.
 */
export function usePluginUis(f1: Scope): PluginUis {
  const plugins = f1.subscribe({ type: "plugin@1" }, ["outputs.ui", "outputs.disabled", "outputs.instanceOf"]);
  const isKnown = ref(false);
  const loads = shallowReactive(new Map<string, Load>());

  /** The plugin that each object is an instance of. Of the first one, that is the object itself. */
  const instances = computed(() =>
    Object.values(plugins.data).map((object) => {
      const { id, name, outputs } = object;
      const plugin = (outputs.instanceOf?.value as { name: string; title: string } | undefined) ?? { name: id.slice("plugin/".length), title: name ?? id };
      return { ...plugin, object, address: outputs.disabled?.value === true ? undefined : outputs.ui?.value };
    }),
  );
  const found = computed(() => {
    const byName = new Map<string, { name: string; title: string; address: string; objects: AccessedObject[] }>();
    for (const { name, title, address, object } of instances.value) {
      if (typeof address !== "string") continue;
      const known = byName.get(name);
      if (known) known.objects.push(object);
      else byName.set(name, { name, title, address, objects: [object] });
    }
    return [...byName.values()];
  });

  async function load(name: string, title: string, address: string) {
    loads.set(name, { address });
    let result: Load;
    try {
      const module: { default?: PluginUi } = await import(/* @vite-ignore */ address);
      if (!module.default) throw new Error("The entry point of its UI must export the result of definePluginUi as its default");
      result = { address, ui: module.default, fills: fillsOf(name, title, module.default), offers: offersOf(name, title, module.default), valueRenderers: valueRenderersOf(name, title, module.default) };
    } catch (error) {
      console.error(`The UI of ${name} could not be loaded:`, error);
      result = { address, problem: `The UI could not be loaded. ${error instanceof Error ? error.message : error}` };
    }
    // Another one can have been asked for in the meantime.
    if (loads.get(name)?.address === address) loads.set(name, result);
  }

  watch(
    found,
    (plugins) => {
      for (const { name, title, address } of plugins) {
        const last = loads.get(name);
        // One that did not work leaves nothing on the page that a new one could get in the way of.
        if (!last || (!last.ui && last.address !== address)) void load(name, title, address);
      }
    },
    { immediate: true },
  );
  plugins.ready.then(() => (isKnown.value = true));

  const isOnItsWay = (name: string) => !loads.get(name)?.ui && loads.get(name)?.problem === undefined;

  return {
    uis: computed(() =>
      found.value.flatMap(({ name, title, address, objects }) => {
        if (isOnItsWay(name)) return [];
        const { ui, fills = [], offers = [], valueRenderers = [], problem, address: loaded } = loads.get(name)!;
        return [{ name, title, ui, fills, offers, valueRenderers, problem, isOutdated: loaded !== address, objects }];
      }),
    ),
    isInstalled: (wanted) => instances.value.some(({ name }) => name === wanted),
    isLoaded: computed(() => isKnown.value && !found.value.some(({ name }) => isOnItsWay(name))),
  };
}
