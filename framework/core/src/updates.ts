import { F1Error } from "@f1/protocol";
import type { Hub } from "./hub.ts";
import { logProblem } from "./log-problem.ts";
import type { Notifications } from "./notifications.ts";
import { callsOn, definitionOf, type OwnCalls } from "./own-calls.ts";

const updateId = "f1/update";
/** How many lines of what is new a notification has. */
const mostNews = 5;

/** In milliseconds. Tests use a shorter one. */
export interface UpdateTimes {
  /** How often F1 looks whether there is a new version, also when nothing has told it to. */
  lookEvery: number;
}

const usualTimes: UpdateTimes = { lookEvery: 30_000 };

/** The versions of F1 in the folder that it runs from. */
export interface Versions {
  /** The one that is there now. */
  current(): Promise<string>;
  /** What has changed since that version, one line for each change and the latest first. Empty when nothing that runs has. */
  newsSince(version: string): Promise<string[]>;
  /** Whether files that belong to F1 are changed and are no part of a version yet. */
  hasUnfinished(): Promise<boolean>;
  /** Calls `listener` soon after there is another version, as far as the computer tells. Returns what ends it. */
  onChange(listener: () => void): () => void;
}

/** What F1 needs in order to be restarted with a new version. */
export interface UpdateSource {
  /** The version that F1 was started with. */
  readonly running: string;
  /** Display name, such as `2026-12-28.3`. Missing when it is not known. */
  readonly release?: string;
  readonly versions: Versions;
  /** Makes everything that the new version needs, without disturbing the one that runs. Fails with a text for a person if it cannot be done. */
  prepare(): Promise<void>;
  /** Stops everything and starts the version that is there now. */
  restart(): void;
}

export interface UpdatesOptions extends UpdateSource {
  /** What people call what is updated. */
  title: string;
  hub: Hub;
  /** Notifies administrators that there is a new version. */
  notifications?: Notifications;
  times?: Partial<UpdateTimes>;
}

/**
 * Tells whether there is a new version of F1, and lets administrators restart F1 with it, with the object `f1/update`. `startUpdates` makes the
 * object and looks for new versions until `stop`. See docs/design/updating.md.
 */
export interface Updates {
  stop(): void;
}

const updateType = {
  type: ["type@1"],
  description: "The version that runs, and whether there is a new one",
  definition: {
    outputs: {
      version: { portType: "state", valueType: "string@1", description: "The version that runs. Open pages load themselves again when it has become another" },
      release: { portType: "state", valueType: "string@1", description: "Release name of the running version: the date of the build, and its number on that date. Missing when it is not known" },
      news: { portType: "state", valueType: { type: "list@1", items: "string@1" }, description: "What is new in the version that Framework1 can be restarted with, the latest first. Empty when there is none" },
      hasUnfinished: { portType: "state", valueType: "boolean@1", name: "Has unfinished changes", description: "Whether files that belong to Framework1 are being changed right now. It is then not restarted, since it would take what is half finished" },
      isUpdating: { portType: "state", valueType: "boolean@1", description: "Whether the new version is being prepared" },
    },
  },
};

export async function startUpdates({ title, hub, notifications, running, release, versions, prepare, restart, times }: UpdatesOptions): Promise<Updates> {
  const { lookEvery } = { ...usualTimes, ...times };
  let news: readonly string[] = [];
  let hasUnfinished = false;
  let isUpdating = false;
  /** Why the new version could not be started, or why nobody knows whether there is one. */
  let updateProblem: string | undefined;
  let lookProblem: string | undefined;
  let hasStopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const shown = () => ({
    version: { value: running },
    ...(release !== undefined && { release: { value: release } }),
    news: { value: news },
    hasUnfinished: { value: hasUnfinished },
    isUpdating: { value: isUpdating },
    error: { value: [updateProblem, lookProblem].filter((text) => text !== undefined) },
  });
  let last = "";
  /** Not to be waited for in a call, since it waits for its turn among the messages. */
  function show() {
    const now = JSON.stringify(shown());
    if (hasStopped || now === last) return;
    last = now;
    hub.patch(updateId, { outputs: shown() }).catch(logProblem);
    notify();
  }
  const source = await notifications?.ownSource("new-versions", { name: "New versions", description: `Notifies administrators when there is a new version of ${title}` });
  /** The latest change is the key, so that somebody who has closed it gets another when there is something newer. */
  function notify() {
    const [latest] = news;
    const more = news.length - mostNews;
    const text = [...news.slice(0, mostNews), ...(more > 0 ? [`and ${more} more`] : [])].join("\n");
    source?.now(latest === undefined ? [] : [{ key: latest, title: `There is a new version of ${title}`, text, to: ["role:administrator"], about: updateId, leadsTo: "#/admin" }]);
  }

  async function look() {
    try {
      const found = await versions.newsSince(running);
      // Nobody needs to know it as long as there is nothing to restart for.
      hasUnfinished = found.length > 0 && (await versions.hasUnfinished());
      // Another version has other reasons to fail.
      if (found[0] !== news[0]) updateProblem = undefined;
      news = found;
      lookProblem = undefined;
    } catch (error) {
      lookProblem = `${title} cannot see whether there is a new version. ${textOf(error)}`;
    }
  }
  async function lookAgain() {
    await look();
    show();
    if (!hasStopped) timer = setTimeout(lookAgain, lookEvery);
  }

  const stopListening = versions.onChange(async () => {
    await look();
    show();
  });

  async function requireFinished() {
    if (await versions.hasUnfinished()) throw new F1Error("conflict", `Files that belong to ${title} are being changed right now. It can be restarted when they are committed`);
  }

  /** The administrator who asked is told in `error`, since it can take longer than anybody waits for an answer. */
  async function update() {
    try {
      await prepare();
      // Somebody can have begun to change something meanwhile.
      await requireFinished();
      if (!hasStopped) restart();
    } catch (error) {
      isUpdating = false;
      updateProblem = `The new version could not be started, and ${title} goes on as it was. ${textOf(error)}`;
      show();
    }
  }

  const calls: OwnCalls = {
    update: {
      definition: { description: "Restarts Framework1 with the new version. It is prepared first, and if that fails, Framework1 goes on as it is" },
      async carryOut(_name, _given, change) {
        if (isUpdating) throw new F1Error("conflict", "The new version is being prepared already");
        isUpdating = true;
        try {
          if ((await versions.newsSince(running)).length === 0) throw new F1Error("not-found", "There is no new version");
          await requireFinished();
        } catch (error) {
          isUpdating = false;
          throw error;
        }
        updateProblem = undefined;
        await change({ outputs: shown() });
        // Not waited for, since everybody's messages would wait too.
        return async () => void update();
      },
    },
  };

  await look();
  hub.answerCalls(updateId, calls);
  await hub.announce("type/update@1", { ...updateType, definition: { ...updateType.definition, calls: definitionOf(calls) } });
  await hub.announce(updateId, { type: ["update@1"], name: "Update", outputs: shown(), calls: callsOn(calls) });
  last = JSON.stringify(shown());
  notify();
  timer = setTimeout(lookAgain, lookEvery);

  return {
    stop() {
      hasStopped = true;
      stopListening();
      clearTimeout(timer);
    },
  };
}

function textOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
