// PROTOTYPE. Builds the page and each plugin separately, each with its own version of Vue.
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
rmSync("dist", { recursive: true, force: true }); mkdirSync("dist/plugins", { recursive: true });
for (const name of ["plugin-lamp-old", "plugin-meter-new", "plugin-own-vue", "page"]) {
  const require = createRequire(`${process.cwd()}/${name}/package.json`);
  const { build } = await import(require.resolve("vite"));
  const plugin = (await import(require.resolve("@vitejs/plugin-vue"))).default;
  await build({
    root: name, configFile: false, logLevel: "warn",
    plugins: [plugin({ compiler: require("vue/compiler-sfc") })],
    define: { __BUILT_WITH__: JSON.stringify(require("vue/package.json").version), "process.env.NODE_ENV": '"development"' },
    build: {
      outDir: `${process.cwd()}/dist${name === "page" ? "" : "/plugins"}`, emptyOutDir: false, minify: false, target: "esnext",
      lib: { entry: name === "page" ? "main.ts" : "index.ts", formats: ["es"], fileName: () => (name === "page" ? "main.js" : `${name}.js`) },
      rolldownOptions: { external: name === "plugin-own-vue" ? [] : ["vue"] },
    },
  });
}
const pageRequire = createRequire(`${process.cwd()}/page/package.json`);
copyFileSync(pageRequire.resolve("vue/dist/vue.runtime.esm-browser.js"), "dist/vue.js");
copyFileSync("page/index.html", "dist/index.html");
