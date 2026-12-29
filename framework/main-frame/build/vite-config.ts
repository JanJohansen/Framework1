import { readFile } from "node:fs/promises";
import vue from "@vitejs/plugin-vue";
import type { InlineConfig, Plugin } from "vite";
import { usualPageFolder } from "./finished-folders.ts";
import { pageVueFile } from "./page-vue.ts";

/** What building the page and developing it have in common. */
export const viteConfig: InlineConfig = {
  configFile: false,
  root: `${import.meta.dir}/..`,
  plugins: [vue(), shareVue()],
  // Vite would otherwise replace `light-dark` for older browsers with something that does not follow what the user chooses.
  build: { outDir: usualPageFolder, emptyOutDir: true, cssTarget: "esnext", rolldownOptions: { external: ["vue"] } },
};

/**
 * Puts Vue in a file of its own next to the finished page, and tells the browser that this is what `vue` means. The plugins are compiled
 * without Vue and get the same copy, because values on the screen stop updating if there are two. While the page
 * is being developed, Vite gives everybody the same copy.
 */
function shareVue(): Plugin {
  let address: string;
  return {
    name: "f1-share-vue",
    apply: "build",
    async generateBundle() {
      const { version } = await import("vue");
      const source = await readFile(pageVueFile, "utf8");
      const fileName = `assets/vue-${version}.js`;
      this.emitFile({ type: "asset", fileName, source });
      address = `/${fileName}`;
    },
    transformIndexHtml: {
      order: "post",
      // It counts only for what comes after it.
      handler: () => [{ tag: "script", attrs: { type: "importmap" }, children: JSON.stringify({ imports: { vue: address } }), injectTo: "head-prepend" }],
    },
  };
}
