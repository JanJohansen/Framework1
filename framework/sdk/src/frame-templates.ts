import { computed, getCurrentInstance, inject, onScopeDispose, provide, type Component, type ComputedRef } from "vue";
import type { ValueLook } from "./value-looks.ts";
import type { Fill } from "./fills.ts";
import type { Offer } from "./offers.ts";
import { defineTemplate } from "./templates.ts";

/** What a plugin shows on the page. It can leave out any of it. */
export interface PluginUi {
  /** Fills `NavigationTemplate`, and is always shown. Without it, a plugin with a view has an entry with only its name. */
  readonly navigation?: Component;
  /**
   * Fills `ViewTemplate`, and exists only while it is open. The property `path` is the part of the web address that belongs to
   * the view, if there is one, and `useViewPath` changes it.
   */
  readonly view?: Component;
  /** Fills `StatusTemplate`, and is always shown in the footer. */
  readonly status?: Component;
  /** Fills `ToolTemplate`, and is always shown as an icon in the top bar. */
  readonly tool?: Component;
  /** Puts the entry at the bottom of the navigation, for what is seldom used. The others are sorted by title. */
  readonly isAtBottom?: boolean;
  /**
   * Shows the entry, the view, the status and the tool only to administrators, for a tool that others have no use for. What it shows in other plugins is there for everybody. It
   * protects nothing, since every client can read all objects.
   */
  readonly isForAdministrators?: boolean;
  /** What it shows in the templates of other plugins, such as how its objects look in the Explorer. Each is made with `fillTemplate`. */
  readonly fills?: readonly Fill[];
  /** Finished parts of it that other plugins can place in their UI, such as an object as the Explorer shows it. Each is made with `offerTemplate`. */
  readonly offers?: readonly Offer[];
  /** How the values of its value types are set and written, wherever they are. Each is made with `defineValueLook`. */
  readonly valueLooks?: readonly ValueLook[];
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
    /** Shows only the content, without the panels, the top bar, the navigation and the footer. The view must then have its own way back. */
    fullScreen?: boolean;
    leftOpen?: boolean;
    rightOpen?: boolean;
    /** What the panel shows, such as the ID of what is selected. When it changes to something else while the panel is hidden, the button that shows the panel lights up for a few seconds. */
    leftShows?: string;
    rightShows?: string;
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

/**
 * Something short in the footer, such as how many lamps are on. It is always shown. When it is filled with nothing, it takes no room. On a phone, the footer is
 * only there while something is wrong, so set `isProblem` while what is shown is that something fails.
 */
export const StatusTemplate = defineTemplate<{ isProblem?: boolean }, { default: {} }>("f1.status@1");

/** An icon in the top bar that is always there, and opens a small window. The content of the window exists only while it is open. */
export const ToolTemplate = defineTemplate<
  { title: string },
  {
    icon: {};
    default: {
      /** Closes the window. The user can also do it with Escape, or with a click outside it. */
      close: () => void;
    };
  }
>("f1.tool@1");

/**
 * Changes the part of the web address that belongs to the view. Without a path, the view is shown as when it was chosen in the navigation. Each change is
 * a step that the back button undoes, unless it `replaces` the address that is there.
 */
export type ChangeViewPath = (path?: string, options?: { readonly replaces?: boolean }) => void;

/** Where the page puts it. As with the connection, a plugin finds it by this name, since it has its own copy of this code. */
const viewPathPlace = "f1:view-path@1";

/** Opens a view of a plugin, with a path if there is one, as the navigation and the links of the page do. */
export type OpenView = (plugin: string, path?: string) => void;

/** Where the page puts it, under a name of its own for the same reason as the view path. */
const openViewPlace = "f1:open-view@1";

/** For the page: decides what the tools and the views get from `useOpenView`. Call it in `setup` of the page. */
export function provideOpenView(open: OpenView): void {
  provide(openViewPlace, open);
}

/**
 * Gives a tool or a view a function that opens any view of any plugin, such as the Explorer at one object, which is how a tool in
 * the top bar leads the user somewhere. Call it directly in `setup`.
 */
export function useOpenView(): OpenView {
  const open = getCurrentInstance() ? inject<OpenView | undefined>(openViewPlace, undefined) : undefined;
  if (!open) throw new Error("useOpenView must be called directly in setup of a component that is part of the frame");
  return open;
}

/** Where the page puts what `useCanOpenView` asks. */
const canOpenViewPlace = "f1:can-open-view@1";

/** For the page: says which plugins have a view that this user can open. Call it in `setup` of the page. */
export function provideCanOpenView(canOpen: (plugin: string) => boolean): void {
  provide(canOpenViewPlace, canOpen);
}

/**
 * Whether the user can open the view of this plugin right now, for a button that leads there. It is not when the plugin is disabled, or is only for administrators. Call it
 * directly in `setup`:
 *
 *     const canOpenExplorer = useCanOpenView("explorer");
 */
export function useCanOpenView(plugin: string): ComputedRef<boolean> {
  const canOpen = inject<(plugin: string) => boolean>(canOpenViewPlace, () => false);
  return computed(() => canOpen(plugin));
}

/** For the page: decides what the components of a view get from `useViewPath`. Call it in `setup` of what is around the view. */
export function provideViewPath(change: ChangeViewPath): void {
  provide(viewPathPlace, change);
}

/**
 * Gives a view the function that changes its part of the web address. As far as it is practical, the address should lead to the same view when
 * somebody copies it and follows it later, so what is selected and which tab is open belong there. The view gets the new path in its property `path`:
 *
 *     const { path } = defineProps<{ path?: string }>();
 *     const changePath = useViewPath();
 *     changePath("hue/lamp-3");                                // #/lamps/hue/lamp-3
 *     changePath("hue/lamp-3:tab=about", { replaces: true });  // The back button does not return to the tab before.
 *
 * Any text can be a path. Call `useViewPath` directly in `setup`.
 */
export function useViewPath(): ChangeViewPath {
  const change = getCurrentInstance() ? inject<ChangeViewPath | undefined>(viewPathPlace, undefined) : undefined;
  if (!change) throw new Error("useViewPath must be called directly in setup of a component that is shown in a view");
  return change;
}

/** Where the page puts what `tellEditing` uses. */
const editingPlace = "f1:editing@1";
/** Takes a function that says whether something is being edited, and returns one that takes it away. */
type AddEditing = (isEditing: () => boolean) => () => void;

/** For the page: gets what every component tells with `tellEditing`. Call it in `setup` of the page. */
export function provideEditing(add: AddEditing): void {
  provide(editingPlace, add);
}

/**
 * Tells the page whether the user is in the middle of something that would be lost if the page were loaded again, such as a form that is not saved.
 * The page then does not do it by itself when F1 has a new version. The function is asked at that moment, for as long as the component is there. What lives longer than
 * the view belongs in the navigation entry of the plugin, which is always there:
 *
 *     tellEditing(() => drafts.size > 0);
 *
 * A text field that the cursor is in and an open `<dialog>` need nothing. Call it directly in `setup`.
 */
export function tellEditing(isEditing: () => boolean): void {
  if (!getCurrentInstance()) throw new Error("tellEditing must be called directly in setup of a component");
  const add = inject<AddEditing | undefined>(editingPlace, undefined);
  if (add) onScopeDispose(add(isEditing));
}
