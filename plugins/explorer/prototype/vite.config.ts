import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

/** `KIT=own` or `KIT=reka` builds the page with only that set of controls, so that `sizes.ts` can compare them. */
const kit = process.env.KIT;
export default defineConfig({
  base: "./",
  plugins: [vue()],
  resolve: { alias: kit ? { "./kits.ts": fileURLToPath(new URL(`./src/kits-${kit}.ts`, import.meta.url)) } : {} },
  build: { modulePreload: { polyfill: false }, assetsDir: ".", rolldownOptions: { output: { codeSplitting: false } } },
});
