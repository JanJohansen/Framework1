import vue from "@vitejs/plugin-vue";
import type { InlineConfig } from "vite";

/** The folder of the web page, with its `index.html`. */
export const pageFolder = `${import.meta.dir}/..`;

/** What building the page and developing it have in common. */
export const viteConfig: InlineConfig = {
  configFile: false,
  root: pageFolder,
  plugins: [vue()],
};
