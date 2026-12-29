import type { Hub } from "./hub.ts";

const appId = "f1/app";

/** What an app says about itself to everybody. */
export interface AppDescription {
  /** What the app is called in code, such as `home`. It never changes. */
  readonly name: string;
  /** What people call it, such as "Home 1". */
  readonly title: string;
  /** The same where there is little room, such as "H1". */
  readonly shortTitle: string;
  /** Where the page gets its icon, such as `/icon.svg`. Missing when it has none. */
  readonly icon?: string;
  /** The tag that says best where an object belongs, such as `room` in a home. Missing when no tag does. */
  readonly groupBy?: string;
}

const appType = {
  type: ["type@1"],
  description: "The app that Framework1 runs as",
  definition: {
    outputs: {
      name: { portType: "state", valueType: "string@1", description: "What the app is called in code. It never changes" },
      title: { portType: "state", valueType: "string@1", description: "What people call the app" },
      shortTitle: { portType: "state", valueType: "string@1", description: "The same where there is little room" },
      icon: { portType: "state", valueType: "string@1", description: "Where the page gets the icon of the app. Missing when it has none" },
      groupBy: { portType: "state", valueType: "string@1", description: "The tag that says best where an object belongs. Lists are grouped by it at first. Missing when no tag does" },
    },
  },
};

/** Makes the object `f1/app`, so that the page and the plugins fit any app without being built for it. */
export async function announceApp(hub: Hub, { name, title, shortTitle, icon, groupBy }: AppDescription): Promise<void> {
  const known = Object.entries({ name, title, shortTitle, icon, groupBy }).filter(([, value]) => value !== undefined);
  await hub.announce("type/app@1", appType);
  await hub.announce(appId, { type: ["app@1"], name: title, outputs: Object.fromEntries(known.map(([key, value]) => [key, { value }])) });
}
