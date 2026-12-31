import { join } from "node:path";
import type { Runtime } from "../src/plugin-server/environments.ts";
import type { ModelId } from "../src/types/catalog.ts";

/** Runs made-up models, and installs nothing. A test sees what is installed, and can make the next installation fail. */
export type MadeUpRuntime = Runtime & { readonly installed: Set<ModelId>; fails: boolean };

export function createMadeUpRuntime(installed: readonly ModelId[]): MadeUpRuntime {
  const runtime: MadeUpRuntime = {
    installed: new Set(installed),
    fails: false,
    environmentOf: (model) => (model === "edda" ? "omnivoice" : ["voxcpm", "omnivoice"].includes(model) ? model : "processor"),
    serverOf: () => ({ command: [process.execPath, join(import.meta.dir, "made-up-server.ts")] }),
    isInstalled: async (model) => runtime.installed.has(model),
    async install(model, tell) {
      tell("Downloading, 50 %");
      if (runtime.fails) throw new Error("The disk is full");
      runtime.installed.add(model);
    },
    uninstall: async (model) => void runtime.installed.delete(model),
  };
  return runtime;
}
