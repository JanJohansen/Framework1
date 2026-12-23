// PROTOTYPE. `bun dev.ts`: the finished page on one port, and one plugin on its own Vite server.
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const pageUrl = "http://localhost:4179";
const load = async (name: string) => {
  const require = createRequire(`${process.cwd()}/${name}/package.json`);
  return { require, vite: await import(require.resolve("vite")), vue: (await import(require.resolve("@vitejs/plugin-vue"))).default };
};
const page = await load("page");
await page.vite.build({ root: "page", configFile: false, logLevel: "warn", plugins: [page.vue()], define: { "process.env.NODE_ENV": '"development"' },
  build: { outDir: `${process.cwd()}/dist`, emptyOutDir: false, minify: false, target: "esnext", lib: { entry: "separate.ts", formats: ["es"], fileName: () => "separate.js" }, rolldownOptions: { external: ["vue"] } } });
copyFileSync("page/separate.html", "dist/separate.html"); rmSync("dist/plugins/plugin-late.js", { force: true });
const source = "plugin-lamp-old/LampNode.vue", original = readFileSync(source, "utf8");

// Building sets NODE_ENV to production, and then Vue's Vite plugin leaves out live updates.
process.env.NODE_ENV = "development";
const lamp = await load("plugin-lamp-old");
const vite = await lamp.vite.createServer({
  root: "plugin-lamp-old", configFile: false, logLevel: "warn",
  plugins: [
    { name: "use-vue-of-the-page", enforce: "pre", resolveId: (id: string) => (id === "vue" ? { id: `${pageUrl}/vue.js`, external: true } : null) },
    lamp.vue({ compiler: lamp.require("vue/compiler-sfc") }),
  ],
  optimizeDeps: { noDiscovery: true, exclude: ["vue"] },
  server: { port: 5181, strictPort: true, cors: true, origin: "http://localhost:5181" },
});
await vite.listen();
Bun.serve({ port: 4179, async fetch(request) {
  const path = new URL(request.url).pathname;
  if (path === "/edit") { writeFileSync(source, original.replace("Lamp: {{", "LAMP EDITED: {{")); return new Response("ok"); }
  if (path === "/install") { copyFileSync("dist/plugins/plugin-meter-new.js", "dist/plugins/plugin-late.js"); return new Response("ok"); }
  if (path === "/results") { await Bun.write("results-separate.json", await request.text()); writeFileSync(source, original); return new Response("ok"); }
  const file = Bun.file(`dist${path === "/" ? "/separate.html" : path}`);
  return (await file.exists()) ? new Response(file) : new Response("Not found", { status: 404 });
} });
console.log(`Open ${pageUrl}`);
