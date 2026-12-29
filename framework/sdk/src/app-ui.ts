import type { Component } from "vue";
import type { EnterAdministratorCode } from "./connection.ts";

/** What an app has instead of that of F1. It can leave out any of it. */
export interface AppUi {
  /** What is in the corner of the main frame, instead of the icon and the short title. It is `height: 3rem` at most, and gets `isNarrow` when there is room only for something like an icon. */
  readonly logo?: Component;
  /** What a browser shows that has not been approved. It gets the properties in `ApprovalScreen`. F1 does the approval itself, and shows its own screen if this one fails. */
  readonly approvalScreen?: Component;
}

/** The properties that an approval screen gets. */
export interface ApprovalScreen {
  /** What this browser shows, so that an administrator can see that it is the right one. */
  code: string;
  /** Whether an administrator has shut this browser out. Otherwise it is new. */
  isDisabled: boolean;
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
