/** Serves the prototype. It uses the Vite and the Vue of the main frame, so that nothing has to be installed for throwaway code. */
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const mainFrame = fileURLToPath(new URL("../../../framework/main-frame/", import.meta.url));
const { resolve } = createRequire(`${mainFrame}package.json`);
const { createServer } = await import(pathToFileURL(resolve("vite")).href);
const { default: vue } = await import(pathToFileURL(resolve("@vitejs/plugin-vue")).href);

const server = await createServer({
  configFile: false,
  root: import.meta.dir,
  cacheDir: `${mainFrame}node_modules/.vite-orchestrator-prototype`,
  plugins: [vue()],
  resolve: { alias: { vue: `${mainFrame}node_modules/vue/dist/vue.runtime.esm-bundler.js` } },
  server: { port: Number(process.env.F1_PORT || 4300), fs: { allow: ["../../.."] } },
  logLevel: "warn",
});
await server.listen();
console.log(`The prototype of the orchestrator is running. Open ${server.resolvedUrls.local[0]}`);
