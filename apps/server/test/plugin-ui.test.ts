import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { connect } from "@f1/sdk";
import { pluginTemplate, pluginsFor, type PluginPackage } from "../src/installed-plugins.ts";
import { compilePlugins } from "../src/finished-files.ts";
import { startServer } from "../src/server.ts";
import { connectApproved } from "./approved-client.ts";
import { madeUpView, writePlugin as writePluginIn } from "./made-up-plugin.ts";

const endings: (() => unknown)[] = [];
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-plugin-ui-`);
  endings.push(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

const writePlugin = (name: string, text = "Hello") => writePluginIn(folder, name, { "View.vue": madeUpView(text) });

const compile = (plugins: readonly PluginPackage[], framework?: string) => compilePlugins(plugins, { uiFolder: `${folder}/finished`, framework });

/** Where the UI of the first plugin is, when F1 is started again with what is there now. */
const addressOf = async (plugin: PluginPackage, framework?: string) => (await compile([plugin], framework))[0]!.ui;

/** Starts F1 with the finished plugins and an approved browser. */
async function start(packages: readonly PluginPackage[]) {
  const plugins = await compile(packages);
  const dataFolder = `${folder}/data`;
  const server = await startServer({ port: 0, plugins, dataFolder, uiFolder: `${folder}/finished` });
  endings.push(server.stop);
  const browser = await connectApproved(server.address, dataFolder);
  endings.push(browser.close);
  return { address: server.address, browser };
}

test("a plugin with only UI tells where its UI is, and the page gets it there", async () => {
  const { address, browser } = await start([await writePlugin("greeting")]);
  const { outputs } = await browser.get("plugin/greeting");
  const ui = outputs!.ui!.value as string;
  const response = await fetch(address + ui);
  expect(response.headers.get("content-type")).toContain("javascript");
  expect(response.headers.get("cache-control")).toContain("immutable");
  const code = await response.text();
  expect(code).toContain("Hello");
  // Its styles come with it.
  expect(code).toContain("teal");
});

test("Vue is left out of the UI, and is asked for by its name", async () => {
  const plugin = await writePlugin("greeting");
  const code = await Bun.file(`${folder}/finished${(await addressOf(plugin))!.replace("/plugins", "")}`).text();
  const imports = new Bun.Transpiler({ loader: "js" }).scanImports(code).map(({ path }) => path);
  expect(new Set(imports)).toEqual(new Set(["vue"]));
  expect(code.length).toBeLessThan(2000);
});

/** A plugin with a part that is loaded when it is needed, which has styles and starts a thread. */
const pluginWithLaterPart = (laterPart = "") =>
  writePluginIn(folder, "greeting", {
    "index.ts": 'import View from "./View.vue";\nexport default { view: View, later: () => import("./later.ts") };\n',
    "later.ts": `import "./later.css";\nimport Counter from "./counter.ts?worker";\n${laterPart}\nexport const start = () => new Counter();\n`,
    "later.css": ".later { color: salmon; }",
    "counter.ts": 'postMessage("counted");\n',
  });

/** The finished files of a plugin, by their paths in its folder. */
async function finishedFiles(plugin: PluginPackage): Promise<Map<string, string>> {
  const at = `${folder}/finished${(await addressOf(plugin))!.replace("/plugins", "").replace("/index.js", "")}`;
  const paths = [...new Bun.Glob("**/*").scanSync(at)].map((path) => path.replaceAll("\\", "/"));
  return new Map(await Promise.all(paths.map(async (path) => [path, await Bun.file(`${at}/${path}`).text()] as const)));
}

test("a part of the UI that is loaded later brings its own styles, which count only in the places of the plugin", async () => {
  const files = await finishedFiles(await pluginWithLaterPart());
  expect(files.get("index.js")).toContain("teal");
  expect(files.get("index.js")).not.toContain("salmon");
  const later = [...files].filter(([, code]) => code.includes("salmon"));
  expect(later).toHaveLength(1);
  expect(later[0]![0]).toEndWith(".js");
  expect(later[0]![1]).toMatch(/@scope\s*\(\[data-plugin=[^)]*greeting/);
});

test("a thread is looked for next to the file that starts it, and is there", async () => {
  const files = await finishedFiles(await pluginWithLaterPart());
  const [path, code] = [...files].find(([, content]) => content.includes("new Worker("))!;
  const address = code.match(/new URL\(["'`]([^"'`]+)["'`],\s*import\.meta\.url\)/)![1]!;
  const found = new URL(address, `http://f1/${path}`).pathname.slice(1);
  expect(files.get(found)).toContain("counted");
});

test("what a later part needs from Vue is checked too", async () => {
  const written = spyOn(console, "error").mockImplementation(() => {});
  endings.push(() => written.mockRestore());
  const [compiled] = await compile([await pluginWithLaterPart('import { useHologram } from "vue";\nexport const hologram = useHologram;')]);
  expect(compiled!.ui).toBeUndefined();
  expect(JSON.stringify(compiled)).toContain("useHologram");
});

test("the finished UI is the same whatever NODE_ENV is, and compiling does not change it", async () => {
  const plugin = await writePlugin("greeting");
  const before = process.env.NODE_ENV;
  const finished: string[] = [];
  try {
    for (const environment of ["production", "development"]) {
      process.env.NODE_ENV = environment;
      const address = await addressOf(plugin, `for ${environment}`);
      finished.push(await Bun.file(`${folder}/finished${address!.replace("/plugins", "")}`).text());
      expect(process.env.NODE_ENV).toBe(environment);
    }
  } finally {
    process.env.NODE_ENV = before;
  }
  expect(finished[1]).toBe(finished[0]!);
});

test("a plugin without a plugin server has no process, does not fail, and nobody else can use its name", async () => {
  const written = spyOn(console, "error").mockImplementation(() => {});
  const started = spyOn(Bun, "spawn");
  try {
    const plugin = await writePlugin("greeting");
    const finished = await compile([plugin]);
    const server = await startServer({ port: 0, plugins: finished, dataFolder: `${folder}/data`, times: { connectWithin: 20 } });
    endings.push(server.stop);
    await Bun.sleep(60);
    expect(started).not.toHaveBeenCalled();
    expect(written).not.toHaveBeenCalled();
    const thief = connect({ url: server.address.replace("http", "ws"), name: "greeting", secret: "made-up" });
    expect(await thief.catch(({ code }) => code)).toBe("not-allowed");
  } finally {
    written.mockRestore();
    started.mockRestore();
  }
});

test("a plugin without UI has no address, also if it had one before", async () => {
  const plugin = await writePlugin("greeting");
  const first = await start([plugin]);
  expect(await first.browser.get("plugin/greeting:outputs.ui.value")).toBeString();
  for (const end of endings.splice(1).reverse()) await end();
  const second = await start([{ name: "greeting", title: "Greeting", serverFile: `${import.meta.dir}/test-plugin.ts` }]);
  expect((await second.browser.get("plugin/greeting")).outputs).not.toHaveProperty("ui");
});

test("the UI is compiled again only when the plugin or the framework has changed", async () => {
  const plugin = await writePlugin("greeting");
  const first = await addressOf(plugin);
  const file = `${folder}/finished${first!.replace("/plugins", "")}`;
  // Not what the compiler writes, so that it can be seen if it has written.
  await Bun.write(file, "kept");
  expect(await addressOf(plugin)).toBe(first);
  expect(await Bun.file(file).text()).toBe("kept");

  await writePlugin("greeting", "Goodbye");
  const second = await addressOf(plugin);
  expect(second).not.toBe(first);
  const third = await addressOf(plugin, "with another Vue");
  expect([first, second]).not.toContain(third);
  // What is not used any more is removed.
  expect(await Bun.file(file).exists()).toBe(false);
});

test("the UI is compiled again when a package that is developed next to the plugin has changed", async () => {
  await Bun.write(`${folder}/kit/package.json`, JSON.stringify({ name: "@acme/kit", exports: "./index.ts" }));
  await Bun.write(`${folder}/kit/index.ts`, 'export const kit = "first";');
  await mkdir(`${folder}/greeting/node_modules/@acme`, { recursive: true });
  // As a workspace does it. On Windows, a junction needs no special rights.
  await symlink(`${folder}/kit`, `${folder}/greeting/node_modules/@acme/kit`, "junction");
  const plugin = await writePluginIn(folder, "greeting", {
    "package.json": JSON.stringify({ name: "@acme/greeting", dependencies: { "@acme/kit": "workspace:*", "@acme/missing": "1.0.0" } }),
    "index.ts": 'import { kit } from "@acme/kit";\nimport View from "./View.vue";\nexport default { view: View, kit };\n',
  });
  const first = await addressOf(plugin);
  expect(await addressOf(plugin)).toBe(first);
  await Bun.write(`${folder}/kit/index.ts`, 'export const kit = "second";');
  const second = await addressOf(plugin);
  expect(second).not.toBe(first);
  expect(await Bun.file(`${folder}/finished${second!.replace("/plugins", "")}`).text()).toContain("second");

  // Also one that only the other package uses.
  await Bun.write(`${folder}/tools/package.json`, JSON.stringify({ name: "@acme/tools", exports: "./index.ts" }));
  await Bun.write(`${folder}/tools/index.ts`, "export const tool = 1;");
  await mkdir(`${folder}/kit/node_modules/@acme`, { recursive: true });
  await symlink(`${folder}/tools`, `${folder}/kit/node_modules/@acme/tools`, "junction");
  await Bun.write(`${folder}/kit/package.json`, JSON.stringify({ name: "@acme/kit", exports: "./index.ts", dependencies: { "@acme/tools": "workspace:*" } }));
  const third = await addressOf(plugin);
  await Bun.write(`${folder}/tools/index.ts`, "export const tool = 2;");
  expect(await addressOf(plugin)).not.toBe(third);
});

/** A plugin whose UI cannot be used, but whose plugin server works. Returns what its object says while it runs. */
async function outputsOfFaulty(view: string) {
  const written = spyOn(console, "error").mockImplementation(() => {});
  endings.push(() => written.mockRestore());
  const plugin = { ...(await writePluginIn(folder, "faulty", { "View.vue": view })), serverFile: `${import.meta.dir}/test-plugin.ts` };
  const { browser } = await start([plugin, await writePlugin("greeting")]);
  const processId = browser.subscribe("faulty/process:outputs.id.value");
  while (typeof processId.data !== "number") await Bun.sleep(5);
  expect((await browser.get("plugin/greeting")).outputs).toHaveProperty("ui");
  return (await browser.get("plugin/faulty")).outputs!;
}

test("a plugin that needs something that the Vue of the page does not have gets an error that names it, and its plugin server runs", async () => {
  const outputs = await outputsOfFaulty('<script setup lang="ts">\nimport { ref, useHologram, useTeleporter as other } from "vue";\nconst shown = ref(useHologram(other));\n</script>\n<template>{{ shown }}</template>\n');
  expect(outputs).not.toHaveProperty("ui");
  expect(outputs.error!.value).toEqual([expect.stringMatching(/^The UI could not be compiled\. It needs useHologram and useTeleporter from Vue/)]);
});

test("a plugin that cannot be compiled gets an error that says where and why, in one line", async () => {
  const outputs = await outputsOfFaulty("<template>\n  <p><b></p>\n</template>\n");
  expect(outputs).not.toHaveProperty("ui");
  expect(outputs.error!.value).toEqual(["The UI could not be compiled. View.vue:2:6: Element is missing end tag."]);
});

test("a file that is missing is named in the error too", async () => {
  const outputs = await outputsOfFaulty('<script setup lang="ts">\nimport { text } from "./nowhere.ts";\n</script>\n<template>{{ text }}</template>\n');
  const [error, ...others] = outputs.error!.value as string[];
  expect(others).toEqual([]);
  expect(error).toContain("./nowhere.ts");
  expect(error).toContain("View.vue");
  expect(error).not.toMatch(/\n|\x1b/);
  expect(error).not.toContain(folder.replaceAll("\\", "/"));
});

test("nothing is written in the folder of the plugin", async () => {
  const plugin = await writePlugin("greeting");
  const before = await readdir(`${folder}/greeting`, { recursive: true });
  await compile([plugin]);
  expect(await readdir(`${folder}/greeting`, { recursive: true })).toEqual(before);
});

test("the plugin template is there only when it is asked for", () => {
  expect(pluginsFor(["bun", "main.ts", "--development"])).not.toContain(pluginTemplate);
  expect(pluginsFor(["bun", "main.ts", "--development", "--template"])).toContain(pluginTemplate);
});

// The editor of the code of scripts is large, so this takes some seconds on a busy computer.
test("the plugins of this repo can be compiled, and contain no Vue of their own", async () => {
  const compiled = await compile(pluginsFor(["--template"]));
  const explorer = compiled.find(({ name }) => name === "explorer")!;
  const code = await Bun.file(`${folder}/finished${explorer.ui!.replace("/plugins", "")}`).text();
  expect(new Set(new Bun.Transpiler({ loader: "js" }).scanImports(code).map(({ path }) => path))).toEqual(new Set(["vue"]));
  expect(compiled.find(({ name }) => name === "home-assistant")).not.toHaveProperty("ui");
});
