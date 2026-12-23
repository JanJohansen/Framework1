// PROTOTYPE. F1 compiles with its own Vue. If that fails, it compiles the same source with the Vue the plugin was written for.
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const f1 = createRequire(`${process.cwd()}/page/package.json`), { build } = await import(f1.resolve("vite")), vuePlugin = (await import(f1.resolve("@vitejs/plugin-vue"))).default;
const available = new Set(Object.keys(f1("vue"))), report: any = {};
const compile = async (root: string, entry: string, output: string, folder: string, ownVue: boolean) => {
  const own = createRequire(`${process.cwd()}/${root}/package.json`);
  const result: any = await build({ root, configFile: false, logLevel: "error", plugins: [vuePlugin({ compiler: (ownVue ? own : f1)("vue/compiler-sfc") })], define: { "process.env.NODE_ENV": '"production"', __VUE_OPTIONS_API__: "true", __VUE_PROD_DEVTOOLS__: "false", __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: "false" },
    resolve: ownVue ? { alias: { vue: own.resolve("vue/dist/vue.runtime.esm-bundler.js") } } : {},
    build: { outDir: `${process.cwd()}/${folder}`, emptyOutDir: false, minify: ownVue, target: "esnext", lib: { entry, formats: ["es"], fileName: () => output }, rolldownOptions: { external: ownVue ? [] : ["vue"] } } });
  return [result].flat().flatMap((bundle: any) => bundle.output);
};
rmSync("dist", { recursive: true, force: true }); mkdirSync("dist/plugins", { recursive: true });
await compile("page", "fallback.ts", "fallback.js", "dist", false);
for (const name of ["plugin-lamp-old", "plugin-too-new"]) {
  const chunks = await compile(name, "index.ts", `${name}.js`, "dist/plugins", false);
  const used = chunks.flatMap((chunk: any) => [...(chunk.code ?? "").matchAll(/import\s*\{([^}]*)\}\s*from\s*"vue"/g)].flatMap((found) => found[1].split(",").map((part: string) => part.trim().split(" as ")[0]).filter(Boolean)));
  const missing = used.filter((item: string) => !available.has(item)); if (missing.length) rmSync(`dist/plugins/${name}.js`);
  writeFileSync(`${name}/separate-entry.ts`, 'export * from "./index";\nexport { mountPlugin } from "../sdk/index";\nexport { version } from "vue";\n');
  const separate = await compile(name, "separate-entry.ts", `${name}.separate.js`, "dist/plugins", true); rmSync(`${name}/separate-entry.ts`);
  report[name] = { missing, separateKilobytes: Math.round(Bun.gzipSync(separate[0].code).length / 1024) };
}
await Bun.write("dist/report.json", JSON.stringify(report)); console.log(report);
copyFileSync(f1.resolve("vue/dist/vue.runtime.esm-browser.prod.js"), "dist/vue.js"); copyFileSync("page/fallback.html", "dist/index.html");
await import("./serve.ts");
