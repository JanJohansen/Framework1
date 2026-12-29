import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Loads `@f1/sdk/vue` once more, as a plugin gets it when F1 compiles the plugin on its own: a copy of
 * the SDK that shares nothing with the other copies, except Vue.
 */
export async function loadSeparateSdk(): Promise<typeof import("@f1/sdk/vue")> {
  const folder = await mkdtemp(join(tmpdir(), "f1-separate-sdk-"));
  try {
    const result = await Bun.build({
      entrypoints: [Bun.resolveSync("@f1/sdk/vue", import.meta.dir)],
      outdir: folder,
      target: "bun",
      plugins: [
        {
          name: "vue-of-the-page",
          setup(build) {
            build.onResolve({ filter: /^vue$/ }, () => ({ path: Bun.resolveSync("vue", import.meta.dir), external: true }));
          },
        },
      ],
    });
    const [file] = result.outputs;
    if (!file) throw new Error("The copy of the SDK was not built");
    return await import(pathToFileURL(file.path).href);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
