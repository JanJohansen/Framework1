import type { Hub } from "./hub.ts";

export interface InstalledPlugin {
  /** The name it connects with, which its object IDs begin with. */
  name: string;
  /** What people call it. */
  title: string;
  /** The path of the program that is its plugin server. */
  program: string;
}

/**
 * The installed plugins, each in a process of its own. `startPlugins` starts them and announces an object
 * for each, and `stop` is finished when all the processes have ended. A plugin that ends by itself is not
 * started again.
 */
export interface PluginProcesses {
  stop(): Promise<void>;
}

export async function startPlugins(hub: Hub, plugins: readonly InstalledPlugin[]): Promise<PluginProcesses> {
  const installed = plugins.map((plugin) => ({ ...plugin, secret: createSecret() }));
  // First of all, so that no other client can ask for one of the names.
  for (const { name, secret } of installed) hub.admitPlugin(name, secret);
  await hub.announce("type/plugin@1", { type: ["type@1"], description: "An installed plugin" });
  for (const { name, title } of plugins) await hub.announce(`plugin/${name}`, { type: ["plugin@1"], name: title, persist: true });
  let isStopping = false;

  const processes = installed.map(({ name, title, program, secret }) => {
    return Bun.spawn([process.execPath, program], {
      // The SDK reads these, so that a plugin does not have to know where F1 is or what it is called.
      env: { ...process.env, F1_ADDRESS: hub.url, F1_NAME: name, F1_SECRET: secret },
      stdio: ["ignore", "inherit", "inherit"],
      windowsHide: true,
      onExit(_, exitCode, signal) {
        if (!isStopping) console.error(`${title} has stopped (${signal ?? `exit code ${exitCode}`})`);
      },
    });
  });

  return {
    async stop() {
      isStopping = true;
      for (const plugin of processes) plugin.kill();
      await Promise.all(processes.map(({ exited }) => exited));
    },
  };
}

function createSecret(): string {
  return crypto.getRandomValues(new Uint8Array(32)).toHex();
}
