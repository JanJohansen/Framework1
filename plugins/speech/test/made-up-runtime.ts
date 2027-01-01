import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Runtime } from "../src/plugin-server/environments.ts";
import type { ModelId } from "../src/types/catalog.ts";

/** While there is a file with this name in the folder of the plugin, no model that needs the graphics card can be loaded. */
export const fullCardFile = "the-graphics-card-is-full";

/** Runs made-up models, and installs nothing. A test sees what is installed, can make the next installation fail, and can fill the graphics card. */
export type MadeUpRuntime = Runtime & { readonly installed: Set<ModelId>; fails: boolean; fillGraphicsCard(isFull: boolean): void };

export function createMadeUpRuntime(installed: readonly ModelId[], folder: string): MadeUpRuntime {
  const fullCard = join(folder, fullCardFile);
  const runtime: MadeUpRuntime = {
    installed: new Set(installed),
    fails: false,
    fillGraphicsCard: (isFull) => (isFull ? writeFileSync(fullCard, "") : rmSync(fullCard, { force: true })),
    environmentOf: (model) => (model === "edda" ? "omnivoice" : ["voxcpm", "omnivoice"].includes(model) ? model : "processor"),
    serverOf: () => ({ command: [process.execPath, join(import.meta.dir, "made-up-server.ts"), fullCard] }),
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
