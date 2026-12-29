import { F1Error } from "@f1/protocol";
import type { CoreDb } from "@f1/core-db";
import { announceFoundPlugins, type FoundPlugin } from "./found-plugins.ts";
import type { Hub } from "./hub.ts";
import type { Notifications } from "./notifications.ts";
import { announcePluginObjects } from "./plugin-objects.ts";
import { createPluginProcesses, type PluginTimes } from "./plugin-processes.ts";
import type { InstalledPlugin, PluginSource } from "./plugin-source.ts";

export interface PluginsOptions {
  hub: Hub;
  times?: Partial<PluginTimes>;
  notifications?: Notifications;
}

/** The plugins before the hub runs. */
export interface PreparedPlugins {
  /** Announces them and starts those that are not disabled. */
  start(options: PluginsOptions): Promise<Plugins>;
}

/**
 * The plugins that are used, and those that could be. Get them with `preparePlugins`, which reads what administrators have decided and makes the plugins
 * ready while nobody waits for them yet, and then `start`. From then on, administrators decide with the calls of the objects, and everything that happens leads to the same
 * step: how each plugin is becomes how it should be.
 */
export interface Plugins {
  /** Finished when all their processes have ended. */
  stop(): Promise<void>;
}

/** What is saved of what has been decided, by the names of the plugins. */
interface Choices {
  /** Those that are used, also if the app does not approve them any more. */
  readonly used: readonly string[];
  /** Those that an administrator has removed, so that the approval of the app does not bring them back. */
  readonly removed: readonly string[];
}

const savedAs = "plugins";

/** A plugin that is used, as it was when that was last looked at. */
interface UsedPlugin {
  /** Missing when its folder is gone. */
  readonly found?: FoundPlugin;
  /** Missing when it cannot be used. */
  readonly installed?: InstalledPlugin;
}

export async function preparePlugins(coreDb: CoreDb, source: PluginSource): Promise<PreparedPlugins> {
  const { approved, extra = [], required = {} } = source;
  let choices = (await coreDb.getPrivate(savedAs)) as Choices | undefined ?? { used: [], removed: [] };
  const isWanted = (name: string) => !choices.removed.includes(name) || required[name] !== undefined;
  await save({ ...choices, used: [...new Set([...approved.filter(isWanted), ...choices.used])] });
  let found = source.find();
  /** Two can have the name, and then only one of them can be used. */
  const findUsed = (name: string) => found.find((each) => each.name === name && each.problem === undefined) ?? found.find((each) => each.name === name);
  /** Those that are used now, by their names. */
  const current = new Map<string, UsedPlugin>();
  /** Those that were made ready before the start. */
  const prepared = new Map(await Promise.all(usedNames().map(async (name) => [name, await lookAt(name)] as const)));

  async function save(next: Choices) {
    await coreDb.savePrivate(savedAs, next);
    choices = next;
  }

  function usedNames(): string[] {
    return [...new Set([...choices.used, ...extra.filter(isWanted)])];
  }

  async function lookAt(name: string): Promise<UsedPlugin> {
    const plugin = findUsed(name);
    return { found: plugin, installed: plugin && plugin.problem === undefined ? await source.install(name) : undefined };
  }

  return {
    async start({ hub, times, notifications }) {
      /** Those that were removed with all that they have saved. */
      const toForget = new Set<string>();
      let hasStopped = false;
      /** One review after the other. The calls do not wait for them, since F1 answers nobody else during a call, and compiling a UI can take seconds. */
      let work: Promise<void> = Promise.resolve();
      const processes = await createPluginProcesses(hub, times, notifications);
      const objects = await announcePluginObjects(hub, usedNames(), {
        onDisabled(name, isDisabled) {
          if (isDisabled) void processes.stop(name);
          else processes.start(name);
        },
        async onRemoved(name, forgetsSaved) {
          await save({ used: choices.used.filter((each) => each !== name), removed: [...new Set([...choices.removed, name])] });
          if (forgetsSaved) toForget.add(name);
          reviewSoon();
        },
      });
      const tellAvailable = await announceFoundPlugins(hub, {
        async onFind() {
          found = source.find();
          reviewSoon();
        },
        async onAdd(name) {
          if (usedNames().includes(name)) return;
          const client = (await hub.get(`client/${name}`)) as { outputs?: { type?: { value?: unknown } } } | undefined;
          if (client !== undefined && client.outputs?.type?.value !== "plugin") throw new F1Error("conflict", `A client is called "${name}" already, so the plugin cannot have the name`);
          await save({ used: extra.includes(name) ? choices.used : [...choices.used, name], removed: choices.removed.filter((each) => each !== name) });
          reviewSoon();
        },
      });
      function reviewSoon() {
        work = work.then(() => (hasStopped ? undefined : review())).catch(console.error);
      }

      /** Makes how each plugin is what it should be, whatever has happened. */
      async function review() {
        for (const name of [...current.keys()]) if (!usedNames().includes(name)) await takeAway(name);
        for (const name of usedNames()) {
          if (!current.has(name) || !Bun.deepEquals(current.get(name)!.found, findUsed(name))) await use(name);
        }
        const used = new Set(usedNames().map(findUsed));
        await tellAvailable(found.filter((plugin) => !used.has(plugin)));
      }

      async function takeAway(name: string) {
        await processes.remove(name);
        await objects.forget(name, toForget.delete(name));
        current.delete(name);
      }

      /** For one that is new, and for one that has changed, whose process then has to begin again. */
      async function use(name: string) {
        const plugin = prepared.get(name) ?? (await lookAt(name));
        prepared.delete(name);
        await processes.remove(name);
        current.set(name, plugin);
        if (plugin.installed) {
          const { serverFile, ...described } = plugin.installed;
          processes.add(plugin.installed);
          await objects.announce({ ...described, neededFor: required[name], hasServer: serverFile !== undefined });
          if (!objects.isDisabled(name)) processes.start(name);
          return;
        }
        // Also then, nobody else gets the name.
        processes.add({ name, title: name });
        await objects.announce({ ...(await lastKnown(name)), ...plugin.found, name, neededFor: required[name], isMissing: plugin.found === undefined, problem: plugin.found?.problem ?? "Its folder is gone. What it has saved is kept, and it goes on when the folder is back" });
      }

      /** What the object of a plugin said about it while its folder was there. */
      async function lastKnown(name: string) {
        const { name: title = name, description, outputs } = ((await hub.get(`plugin/${name}`)) ?? {}) as { name?: string; description?: string; outputs?: Record<string, { value?: any }> };
        return { title, description, version: outputs?.version?.value, icon: outputs?.icon?.value, hasServer: outputs?.server?.value === true };
      }

      const first = work.then(review);
      work = first.catch(() => {});
      await first;
      return {
        async stop() {
          hasStopped = true;
          await work;
          await processes.stopAll();
        },
      };
    },
  };
}
