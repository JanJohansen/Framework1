import type { Subscription } from "./subscriptions.ts";

/** What the app that F1 runs as says about itself, for plugins that fit any app. Get it with `appFrom`. All of it is missing until F1 has answered, which it has before the page shows anything of a plugin. */
export interface App {
  /** What people call the app, such as "Home 1". Use it where you would otherwise write what the whole system is called. */
  readonly title: string;
  /** The same where there is little room, such as "H1". */
  readonly shortTitle: string;
  /** Where the page gets its icon. Missing when the app has none. */
  readonly icon: string | undefined;
  /** The tag that says best where an object belongs, such as `room` in a home. Lists show its values below the names, and are grouped by it at first. Missing when the app has none. */
  readonly groupBy: string | undefined;
}

interface AppScope {
  subscribe(address: string): Subscription<unknown, never, never>;
}

/** What the app says, as the object `f1/app` has it. In a Vue component, give it what `useF1` returns, and what is worked out from it follows. */
export function appFrom(f1: object): App {
  const app = (f1 as AppScope).subscribe("f1/app") as Subscription<{ outputs?: Record<string, { value?: string }> } | undefined>;
  const valueOf = (name: string) => app.data?.outputs?.[name]?.value;
  return {
    get title() {
      return valueOf("title") ?? "Framework1";
    },
    get shortTitle() {
      return valueOf("shortTitle") ?? "F1";
    },
    get icon() {
      return valueOf("icon");
    },
    get groupBy() {
      return valueOf("groupBy");
    },
  };
}
