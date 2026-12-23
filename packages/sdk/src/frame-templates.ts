import type { Component } from "vue";
import { defineTemplate } from "./templates.ts";

/** The components that a plugin places in the main frame. It can leave out any of them. */
export interface PluginUi {
  /** Fills `ViewTemplate`. */
  readonly view?: Component;
}

/**
 * Says what the UI of a plugin consists of. The entry point of the UI exports the result as its default:
 *
 *     export default definePluginUi({ view: LampsView });
 */
export function definePluginUi(ui: PluginUi): PluginUi {
  return ui;
}

/** The entry of a plugin in the navigation of the main frame. It is always shown, also while the view of the plugin is closed. */
export const NavigationTemplate = defineTemplate<
  { title: string },
  {
    icon: {};
    /** Something short that the user should notice, such as how many wait for an approval. */
    badge: {};
  }
>("f1.navigation@1");

/** What the main frame shows when the user has selected the entry of the plugin. */
export const ViewTemplate = defineTemplate<{ title: string }, { default: {} }>("f1.view@1");
