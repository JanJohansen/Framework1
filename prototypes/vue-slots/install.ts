// PROTOTYPE. F1 compiles the source code of a plugin when it is installed, with the Vue version of F1 itself.
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
const f1 = createRequire(`${process.cwd()}/page/package.json`); // only the tools and the Vue of F1 are used
const { build } = await import(f1.resolve("vite")), vuePlugin = (await import(f1.resolve("@vitejs/plugin-vue"))).default;
const compiler = f1("vue/compiler-sfc"), available = new Set(Object.keys(f1("vue"))), report: Record<string, unknown> = {};
const compile = async (root: string, entry: string, output: string, folder: string) => {
  const result: any = await build({ root, configFile: false, logLevel: "error", plugins: [vuePlugin({ compiler })], define: { "process.env.NODE_ENV": '"development"' },
    build: { outDir: `${process.cwd()}/${folder}`, emptyOutDir: false, minify: false, target: "esnext", lib: { entry, formats: ["es"], fileName: () => output }, rolldownOptions: { external: ["vue"] } } });
  return [result].flat().flatMap((bundle: any) => bundle.output);
};
rmSync("dist", { recursive: true, force: true }); mkdirSync("dist/plugins", { recursive: true });
await compile("page", "installed.ts", "installed.js", "dist");
for (const name of ["plugin-lamp-old", "plugin-own-vue", "plugin-too-new"]) {
  const started = performance.now(), chunks = await compile(name, "index.ts", `${name}.js`, "dist/plugins");
  const used = chunks.flatMap((chunk: any) => [...(chunk.code ?? "").matchAll(/import\s*\{([^}]*)\}\s*from\s*"vue"/g)].flatMap((found) => found[1].split(",").map((part: string) => part.trim().split(" as ")[0]).filter(Boolean)));
  const missing = used.filter((name: string) => !available.has(name));
  if (missing.length) rmSync(`dist/plugins/${name}.js`);
  report[name] = { milliseconds: Math.round(performance.now() - started), writtenFor: createRequire(`${process.cwd()}/${name}/package.json`)("vue/package.json").version, missing };
}
await Bun.write("dist/report.json", JSON.stringify(report, null, 1)); console.log(report);
copyFileSync(f1.resolve("vue/dist/vue.runtime.esm-browser.js"), "dist/vue.js"); copyFileSync("page/installed.html", "dist/index.html");
await import("./serve.ts");
