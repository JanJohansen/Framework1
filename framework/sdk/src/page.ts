import { getCurrentInstance, inject, provide } from "vue";
import type { NotificationSeverity } from "@f1/protocol";
import { defineTemplate } from "./templates.ts";

/** What a main frame can show of a plugin, with `PluginPart`. */
export type PluginPartName = "navigation" | "view" | "status" | "tool";

/** A plugin that has UI and is not disabled, as a main frame needs it. */
export interface PluginOnPage {
  /** What it is called in the web address. */
  readonly name: string;
  /** What people call it. */
  readonly title: string;
  /** What it has. One with a view always has a navigation entry too, and so has one whose UI could not be loaded, whose view then says why. */
  readonly parts: readonly PluginPartName[];
  /** Whether its entry belongs at the end of the navigation, since it is seldom used. */
  readonly isAtBottom: boolean;
  /** Whether the role of this browser lets it open the page, which needs the access level Use to the object of the plugin. Otherwise its `parts` are neither a navigation entry nor a view. */
  readonly mayOpen: boolean;
  /** Why its UI could not be loaded. */
  readonly problem?: string;
  /** Whether the plugin has got another UI since the page was loaded. The page keeps the one it has until it is loaded again. */
  readonly isOutdated: boolean;
}

/** A notification that is current, for this browser. */
export interface ShownNotification {
  readonly id: string;
  readonly title: string;
  readonly text?: string;
  readonly severity: NotificationSeverity;
  readonly sourceName: string;
  readonly leadsTo?: string;
  readonly startedAt: number;
  /** When its cause was gone, for one that somebody still has to acknowledge. */
  readonly endedAt?: number;
}

/** The current notifications, which a main frame shows as it likes. */
export interface Notifications {
  /** Those that this browser gets, the most serious first and then the newest. */
  readonly current: readonly ShownNotification[];
  /** Those of them that have a popup. */
  readonly popups: readonly ShownNotification[];
  /** Why one could not be closed, by its ID. */
  readonly refusals: Readonly<Record<string, string>>;
  /** Closes it on every page. */
  close(id: string): Promise<void>;
  /** A popup that goes away by itself waits while somebody has the mouse over it. */
  hold(id: string, isHeld: boolean): void;
}

/** One of the themes that the app has. */
export interface ThemeChoice {
  readonly key: string;
  /** What people see. */
  readonly title: string;
}

/**
 * What the page loader gives the main frame, which gets it with `usePage`. All of it is reactive. The connection is what `useF1` gives, as in a plugin, and what the app is called is in
 * `appFrom`. See docs/design/main-frame.md for what a main frame must have.
 */
export interface Page {
  /** In the order in which they were installed. */
  readonly plugins: readonly PluginOnPage[];
  /** Whether there is nothing left to wait for. */
  readonly isLoaded: boolean;
  /** Whether the plugin is installed, also if it has no UI or is disabled. Only sure when `isLoaded`. */
  isInstalled(plugin: string): boolean;
  /** Whose view the web address leads to, and the part that belongs to that view. Missing when the address does not say what to show. */
  readonly address: { readonly plugin: string; readonly path?: string } | undefined;
  /** As when the user follows a link, so the back button returns to where they were. */
  open(plugin: string, path?: string): void;
  /** The same without a step for the back button, for what the main frame decides itself, such as what to show at first. */
  replace(plugin: string, path?: string): void;
  /** What a link to a view has in its `href`. */
  addressOf(plugin: string, path?: string): string;
  readonly notifications: Notifications;
  /** What the user can choose between. The first is what everyone begins with. */
  readonly themes: readonly ThemeChoice[];
  /** The key of the one that the user has chosen, which the main frame can change. The page follows at once, and the browser remembers it. */
  theme: string;
  /** F1 has another version than the page, and somebody is editing, so the user decides when the page is loaded again. Otherwise it happens by itself. */
  readonly needsReload: boolean;
  reload(): void;
  /** What the app wants to have on the page and could not get, for the user. */
  readonly problem: string | undefined;
}

/** Where the page loader puts it. The name stays the same, since an app has its own copy of this code. */
const pagePlace = "f1:page@1";

/** For the page loader: decides what `usePage` gives. */
export function providePage(page: Page): void {
  provide(pagePlace, page);
}

/** Gives a main frame the plugins, the address and the rest that it shows. Call it directly in `setup`. */
export function usePage(): Page {
  const page = getCurrentInstance() ? inject<Page | undefined>(pagePlace, undefined) : undefined;
  if (!page) throw new Error("usePage must be called directly in setup of a component that is part of the main frame");
  return page;
}

/**
 * Shows one part of a plugin, in a main frame. What the plugin puts in it is shown by the component that the main frame has provided for the template of that part, such as
 * `NavigationTemplate`. The view gets its part of the web address by itself:
 *
 *     <PluginPart v-for="{ name } in page.plugins" :key="name" :plugin="name" part="status" />
 *
 * Give it a `key` with the name of the plugin, since another plugin must get another place. A part that fails says so where it is, and an entry in the navigation gets a "!" as its
 * badge. The slot `failed` is for a place that is too small for a text, and is then shown instead.
 */
export const PluginPart = defineTemplate<{ plugin: string; part: PluginPartName }, { failed: { problem: string } }>("f1.plugin-part@1");
