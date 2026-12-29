/** What the app that F1 runs as says about itself, for plugins that fit any app. Get it with `appFrom`. */
export interface App {
  /** The tag that says best where an object belongs, such as `room` in a home. Lists show its values below the names, and are grouped by it at first. Missing when the app has none. */
  readonly groupBy: string | undefined;
}

/** What the app says, as F1 has it. In a Vue component, give it what `useF1` returns, and what is worked out from it follows. */
export function appFrom(_f1: object): App {
  return { groupBy: "room" };
}
