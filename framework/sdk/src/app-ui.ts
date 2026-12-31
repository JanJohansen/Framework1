import type { Component } from "vue";
import type { EnterAdministratorCode } from "./connection.ts";

/** What an app has instead of that of F1. It can leave out any of it. */
export interface AppUi {
  /** What is in the corner of the main frame, instead of the icon and the short title. It is `height: 3rem` at most, and gets `isNarrow` when there is room only for something like an icon. */
  readonly logo?: Component;
  /** What a browser shows that has not been approved. It gets the properties in `ApprovalScreen`. F1 does the approval itself, and shows its own screen if this one fails. */
  readonly approvalScreen?: Component;
  /**
   * What is around the views of the plugins: the top bar, the navigation and the footer, or whatever the app has instead. It gets what it shows with `usePage`. The `logo` is only in the main
   * frame of F1, which is also shown if this one fails before anything of it is seen.
   */
  readonly mainFrame?: Component;
  readonly controls?: AppControls;
}

/**
 * Controls that are used instead of those of F1, in all plugins and wherever a value is set. Each gets the properties of the one that it replaces, such as `ControlProperties<boolean>` for a switch, and
 * emits `update:modelValue`. One that cannot be drawn is replaced by that of F1.
 */
export interface AppControls {
  readonly switch?: Component;
  readonly slider?: Component;
  readonly choice?: Component;
  readonly color?: Component;
}

/** The properties that an approval screen gets. */
export interface ApprovalScreen {
  /** What this browser shows, so that an administrator can see that it is the right one. */
  code: string;
  /** Whether an administrator has shut this browser out. Otherwise it is new. */
  isDisabled: boolean;
  /** Whether an administrator has refused to let this browser in. The code is then of no use, and nobody is asked. */
  isRefused: boolean;
  /** Tries an administrator code, and fails with a text for the user when it is wrong. When it is right, the page goes on by itself. */
  enterAdministratorCode: EnterAdministratorCode;
  /** What people call the app. */
  title: string;
}

/**
 * Says what the UI of an app consists of. It is a package of its own, in `ui` in the folder of the app, and its entry point exports the result as its default:
 *
 *     export default defineAppUi({ logo: Logo, approvalScreen: Welcome });
 */
export function defineAppUi(ui: AppUi): AppUi {
  return ui;
}
