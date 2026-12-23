// PROTOTYPE. Builds the page and each plugin separately. Vue is left out, and comes from the page.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import vue from "@vitejs/plugin-vue";
import { build } from "vite";

const here = import.meta.dir;
rmSync(`${here}/dist`, { recursive: true, force: true });
mkdirSync(`${here}/dist/plugins`, { recursive: true });
const compile = (root: string, entry: string, name: string, folder: string) =>
  build({
    root, configFile: false, logLevel: "warn", plugins: [vue()], define: { "process.env.NODE_ENV": '"development"' },
    build: { outDir: folder, emptyOutDir: false, minify: false, target: "esnext", cssMinify: false, lib: { entry, formats: ["es"], fileName: () => `${name}.js`, cssFileName: name }, rolldownOptions: { external: ["vue"] } },
  });

await compile(`${here}/page`, "main.ts", "page", `${here}/dist`);
const names = readdirSync(`${here}/plugins`);
for (const name of names) {
  await compile(`${here}/plugins/${name}`, "index.ts", name, `${here}/dist/plugins`);
  // Because F1 compiles the plugin, it can keep the styles of the plugin inside the plugin's own places.
  const file = `${here}/dist/plugins/${name}.css`;
  const css = existsSync(file) ? await Bun.file(file).text() : "";
  await Bun.write(file, `@scope ([data-plugin="${name}"]) {\n${css}\n}\n`);
  await Bun.write(`${here}/dist/plugins/${name}.unguarded.css`, css);
}
await Bun.write(`${here}/dist/plugins.json`, JSON.stringify(names));
copyFileSync(`${here}/node_modules/vue/dist/vue.runtime.esm-browser.js`, `${here}/dist/vue.js`);
copyFileSync(`${here}/page/index.html`, `${here}/dist/index.html`);
