import { F1Error } from "@f1/protocol";
import type { CoreDb } from "@f1/core-db";
import { announceFoundPlugins, differenceBetween, type FoundPlugin } from "./found-plugins.ts";
import type { Hub } from "./hub.ts";
import { logProblem } from "./log-problem.ts";
import type { Notifications } from "./notifications.ts";
import { announcePluginObjects } from "./plugin-objects.ts";
import { createPluginProcesses, type PluginTimes, type WriteLine } from "./plugin-processes.ts";
import { problemWithPluginName, type InstalledPlugin, type PluginSource } from "./plugin-source.ts";

export interface PluginsOptions {
  hub: Hub;
  /** Where each plugin gets a folder for files of its own. */
  filesFolder: string;
  times?: Partial<PluginTimes>;
  notifications?: Notifications;
  /** Gets each line that a plugin writes, instead of the window of F1. */
  writeLine?: WriteLine;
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
  /** Those besides the first of each plugin, which has the name of the plugin and is in `used`. An earlier version saved none. */
  readonly instances?: readonly Instance[];
}

/** One more of a plugin that can have several. */
interface Instance {
  /** What its IDs begin with. */
  readonly name: string;
  /** What people call it. */
  readonly title: string;
  /** The name of the plugin. */
  readonly plugin: string;
}

const savedAs = "plugins";

/** An instance of a plugin that is used, as the plugin was when that was last looked at. */
interface UsedPlugin {
  /** The name of the plugin. */
  readonly plugin: string;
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
  /** Each plugin that was found is made ready once, for all its instances. */
  const installing = new WeakMap<FoundPlugin, Promise<InstalledPlugin>>();
  /** Those that are used now, by their names. */
  const current = new Map<string, UsedPlugin>();

  async function save(next: Choices) {
    await coreDb.savePrivate(savedAs, next);
    choices = next;
  }

  const instanceCalled = (name: string) => choices.instances?.find((instance) => instance.name === name);
  const pluginOf = (name: string) => instanceCalled(name)?.plugin ?? name;

  /** The names of all instances that are used. */
  function usedNames(): string[] {
    return [...new Set([...choices.used, ...extra.filter(isWanted), ...(choices.instances ?? []).map(({ name }) => name)])];
  }

  async function lookAt(name: string): Promise<UsedPlugin> {
    const plugin = findUsed(pluginOf(name));
    if (!plugin || plugin.problem !== undefined) return { plugin: pluginOf(name), found: plugin };
    if (!installing.has(plugin)) installing.set(plugin, source.install(plugin.name));
    return { plugin: plugin.name, found: plugin, installed: await installing.get(plugin)! };
  }

  /** Those that were made ready before the start. */
  const prepared = new Map(await Promise.all(usedNames().map(async (name) => [name, await lookAt(name)] as const)));

  return {
    async start({ hub, filesFolder, times, notifications, writeLine }) {
      /** Those that were removed with all that they have saved. */
      const toForget = new Set<string>();
      let hasStopped = false;
      /** One review after the other. The calls do not wait for them, since F1 answers nobody else during a call, and compiling a UI can take seconds. */
      let work: Promise<void> = Promise.resolve();
      const processes = await createPluginProcesses({ hub, filesFolder, times, notifications, writeLine });
      const objects = await announcePluginObjects(hub, usedNames(), {
        onDisabled(name, isDisabled) {
          if (isDisabled) void processes.stop(name);
          else processes.start(name);
        },
        async onRemoved(name, forgetsSaved) {
          if (instanceCalled(name)) await save({ ...choices, instances: choices.instances!.filter((instance) => instance.name !== name) });
          else await save({ ...choices, used: choices.used.filter((each) => each !== name), removed: [...new Set([...choices.removed, name])] });
          if (forgetsSaved) toForget.add(name);
          reviewSoon();
        },
        async onInstance(plugin, name, title) {
          const problem = problemWithPluginName(name);
          if (problem !== undefined) throw new F1Error("invalid", `"${name}" cannot be the ID of a plugin. ${problem}`);
          await requireFree(name);
          if (found.some((each) => each.name === name)) throw new F1Error("conflict", `There is a plugin called "${name}" already`);
          await save({ ...choices, instances: [...(choices.instances ?? []), { name, title, plugin }] });
          reviewSoon();
        },
      });

      /** An ID begins with the name of whoever owns it, so no two can have the same. */
      async function requireFree(name: string) {
        if (usedNames().includes(name)) throw new F1Error("conflict", `There is a plugin called "${name}" already`);
        const client = (await hub.get(`client/${name}`)) as { outputs?: { type?: { value?: unknown } } } | undefined;
        if (client !== undefined && client.outputs?.type?.value !== "plugin") throw new F1Error("conflict", `A client is called "${name}" already, so a plugin cannot have the name`);
      }

      const tellAvailable = await announceFoundPlugins(hub, {
        async onFind() {
          const before = found;
          found = source.find();
          reviewSoon();
          return differenceBetween(before, found);
        },
        async onAdd(name) {
          if (usedNames().includes(name) && !instanceCalled(name)) return;
          await requireFree(name);
          await save({ ...choices, used: extra.includes(name) ? choices.used : [...choices.used, name], removed: choices.removed.filter((each) => each !== name) });
          reviewSoon();
        },
      });
      function reviewSoon() {
        work = work.then(() => (hasStopped ? undefined : review())).catch(logProblem);
      }

      /** Makes how each plugin is what it should be, whatever has happened. */
      async function review() {
        for (const name of [...current.keys()]) if (!usedNames().includes(name)) await takeAway(name);
        for (const name of usedNames()) {
          if (!current.has(name) || !Bun.deepEquals(current.get(name)!.found, findUsed(pluginOf(name)))) await use(name);
        }
        const used = new Set(usedNames().filter((name) => !instanceCalled(name)).map(findUsed));
        await tellAvailable(found.filter((plugin) => !used.has(plugin)));
      }

      async function takeAway(name: string) {
        await processes.remove(name);
        const { plugin } = current.get(name)!;
        current.delete(name);
        const forgetsSaved = toForget.delete(name);
        if (forgetsSaved) await processes.forgetFiles(name);
        await objects.forget(name, { forgetsSaved, keepsTypes: [...current.values()].some((other) => other.plugin === plugin) });
      }

      /** For one that is new, and for one that has changed, whose process then has to begin again. */
      async function use(name: string) {
        const plugin = prepared.get(name) ?? (await lookAt(name));
        prepared.delete(name);
        await processes.remove(name);
        current.set(name, plugin);
        const instance = instanceCalled(name);
        /** What another instance has instead of what the plugin has. */
        const asInstance = instance && { name, title: instance.title, canHaveSeveral: false, instanceOf: { name: instance.plugin, title: plugin.found?.title ?? instance.plugin } };
        if (plugin.installed) {
          const { serverFile, ...described } = { ...plugin.installed, ...asInstance };
          processes.add({ ...described, serverFile, plugin: plugin.plugin });
          await objects.announce({ ...described, neededFor: required[name], hasServer: serverFile !== undefined });
          if (!objects.isDisabled(name)) processes.start(name);
          return;
        }
        // Also then, nobody else gets the name.
        processes.add({ name, title: name, plugin: plugin.plugin });
        await objects.announce({ ...(await lastKnown(name)), ...plugin.found, name, ...asInstance, neededFor: required[name], isMissing: plugin.found === undefined, problem: plugin.found?.problem ?? "Its folder is gone. What it has saved is kept, and it goes on when the folder is back" });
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
