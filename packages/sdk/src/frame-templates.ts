import { getCurrentInstance, inject, provide, type Component } from "vue";
import { defineTemplate } from "./templates.ts";

/** The components that a plugin places in the main frame. It can leave out any of them. */
export interface PluginUi {
  /** Fills `NavigationTemplate`, and is always shown. Without it, a plugin with a view has an entry with only its name. */
  readonly navigation?: Component;
  /**
   * Fills `ViewTemplate`, and exists only while it is open. The property `path` is the part of the web address that belongs to
   * the view, if there is one, and `useViewPath` changes it.
   */
  readonly view?: Component;
  /** Puts the entry at the bottom of the navigation, for what is seldom used. The others are sorted by title. */
  readonly isAtBottom?: boolean;
}

/**
 * Says what the UI of a plugin consists of. The entry point of the UI exports the result as its default:
 *
 *     export default definePluginUi({ navigation: LampsNavigation, view: LampsView });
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

/**
 * What the main frame shows when the user has selected the entry of the plugin. A panel, and the button that shows and hides it, exist while
 * its slot has content. The user decides whether it is open, unless the view does so with `v-model:left-open` or `v-model:right-open`.
 */
export const ViewTemplate = defineTemplate<
  {
    title: string;
    leftTitle?: string;
    rightTitle?: string;
    /** Leaves out the space around the content, for a view such as the flow editor. */
    edgeToEdge?: boolean;
    leftOpen?: boolean;
    rightOpen?: boolean;
    "onUpdate:leftOpen"?: (open: boolean) => void;
    "onUpdate:rightOpen"?: (open: boolean) => void;
  },
  {
    left: {};
    /** In the top bar. */
    toolbar: {};
    default: {};
    right: {};
    /** At the right end of the footer. */
    footer: {};
  }
>("f1.view@1");

/** Changes the part of the web address that belongs to the view. Without a path, the view is shown as when it was chosen in the navigation. */
export type ChangeViewPath = (path?: string) => void;

/** Where the page puts it. As with the connection, a plugin finds it by this name, since it has its own copy of this code. */
const viewPathPlace = "f1:view-path@1";

/** For the page: decides what the components of a view get from `useViewPath`. Call it in `setup` of what is around the view. */
export function provideViewPath(change: ChangeViewPath): void {
  provide(viewPathPlace, change);
}

/**
 * Gives a view the function that changes its part of the web address. What the user has selected belongs there, so that a
 * link can lead to it, and the back button leaves it. The view gets the new path in its property `path`:
 *
 *     const { path } = defineProps<{ path?: string }>();
 *     const changePath = useViewPath();
 *     changePath("hue/lamp-3");        // #/lamps/hue/lamp-3
 *
 * Any text can be a path. Call `useViewPath` directly in `setup`.
 */
export function useViewPath(): ChangeViewPath {
  const change = getCurrentInstance() ? inject<ChangeViewPath | undefined>(viewPathPlace, undefined) : undefined;
  if (!change) throw new Error("useViewPath must be called directly in setup of a component that is shown in a view");
  return change;
}
