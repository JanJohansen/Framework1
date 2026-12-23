import type { ComputedRef, InjectionKey, Ref } from "vue";

/** What the parts of the frame have in common. `App` provides it. Plugins never see it. */
export interface Frame {
  /** The name of the plugin whose view is open. */
  readonly current: ComputedRef<string | undefined>;
  /** Whether the names in the navigation are shown. On a narrow screen, they always are. */
  readonly showsNames: Ref<boolean>;
  /** What the plugins call their entries and views, by the names of the plugins. They are known only when they have been drawn. */
  readonly navigationTitles: Map<string, string>;
  readonly viewTitles: Map<string, string>;
}

export const frameKey: InjectionKey<Frame> = Symbol("frame");

/** The name of the plugin that a place on the page belongs to. `PluginPlace` provides it. */
export const pluginKey: InjectionKey<string> = Symbol("plugin");
