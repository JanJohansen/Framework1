import type { Hub } from "./hub.ts";

/** One line that the server, a plugin server or an update has written. */
export interface LogLine {
  /** Milliseconds since 1970 in UTC, when it was written. */
  readonly ts: number;
  /** The ID of the object that it comes from: `f1/app`, `f1/update` or a plugin, such as `plugin/audio`. */
  readonly source: string;
  /** Whether it was written to stderr. */
  readonly isError: boolean;
  readonly text: string;
}

/** What has been written lately, and what is written from now on. The supervisor keeps it, and the server gets it from there. */
export interface Log {
  latest(): readonly LogLine[];
  /** Returns what ends it. */
  onLines(listener: (lines: readonly LogLine[]) => void): () => void;
}

const appId = "f1/app";
/** An object of its own, so that a rule of a role can hide it. Every page needs the other. */
const logId = "f1/log";

/** What an app says about itself to everybody. */
export interface AppDescription {
  /** What the app is called in code, such as `home`. It never changes. */
  readonly name: string;
  /** Display name, such as "Home 1". */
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
  description: "The app that is running",
  definition: {
    outputs: {
      name: { portType: "state", valueType: "string@1", description: "What the app is called in code. It never changes" },
      title: { portType: "state", valueType: "string@1", description: "Display name of the app" },
      shortTitle: { portType: "state", valueType: "string@1", description: "The same where there is little room" },
      icon: { portType: "state", valueType: "string@1", description: "Where the page gets the icon of the app. Missing when it has none" },
      groupBy: { portType: "state", valueType: "string@1", description: "The tag that says best where an object belongs. Lists are grouped by it at first. Missing when no tag does" },
    },
  },
};

const logType = {
  type: ["type@1"],
  description: "The log of the app",
  definition: {
    isSystem: true,
    outputs: {
      lines: { portType: "stream", valueType: "bytes@1", description: "What F1, its plugins and an update write to stdout and stderr. Each piece is a list of lines in JSON, with `ts`, `source`, `isError` and `text`. The first has the latest lines" },
    },
  },
};

/**
 * Makes the object `f1/app`, so that the page and the plugins fit any app without being built for it, and `f1/log`, which sends the log. Without `log`, nobody keeps it and there is no such object, as when F1
 * was not started with `bun start` or in a container.
 */
export async function announceApp(hub: Hub, { name, title, shortTitle, icon, groupBy }: AppDescription, log?: Log): Promise<void> {
  const known = Object.entries({ name, title, shortTitle, icon, groupBy }).filter(([, value]) => value !== undefined);
  await hub.announce("type/app@1", appType);
  if (log) {
    hub.answerStreams(`${logId}:outputs.lines`, (stream) => {
      const send = (lines: readonly LogLine[]) => stream.send(new TextEncoder().encode(JSON.stringify(lines)));
      send(log.latest());
      stream.onClosed(log.onLines(send));
    });
    await hub.announce("type/log@1", logType);
    await hub.announce(logId, { type: ["log@1"], name: "Log", outputs: { lines: {} } });
  }
  await hub.announce(appId, { type: ["app@1"], name: title, outputs: Object.fromEntries(known.map(([key, value]) => [key, { value }])) });
}
