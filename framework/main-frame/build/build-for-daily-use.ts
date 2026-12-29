import type { InlineConfig } from "vite";

let running = 0;
let before: string | undefined;

/**
 * Builds something with Vite for daily use, whatever the environment says. Vite and the compiler of Vue look at `NODE_ENV`, and
 * would otherwise make something for development when a test or a developer has set it. Several can run at the same time. Vite
 * is loaded only now, since there is mostly nothing to build.
 */
export async function buildForDailyUse(config: InlineConfig) {
  const { build } = await import("vite");
  if (running++ === 0) {
    before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
  }
  try {
    return await build(config);
  } finally {
    if (--running === 0) {
      // The plugin servers that are started later get the environment too.
      if (before === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = before;
    }
  }
}
