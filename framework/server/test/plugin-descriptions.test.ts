import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { choosePlugins, type App } from "../src/app.ts";
import { compilePlugins } from "../src/finished-files.ts";
import { findPlugins } from "../src/plugin-descriptions.ts";
import { startServer } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";
import { madeUpView } from "../testing/made-up-plugin.ts";

let folder: string;
let zoo: App;
beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-plugin-descriptions-`);
  zoo = { name: "zoo", title: "The Zoo", shortTitle: "Zoo", pluginFolders: [`${folder}/own`, `${folder}/generic`] };
});
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

const usual = { title: "Lion", version: "1.0.0", f1: 1, server: "server.js" };
/** Writes a plugin whose server says that it has run, which none of them may do by being found. */
async function write(path: string, changes: Record<string, unknown> | string = {}, files: Record<string, string> = {}) {
  const name = path.split("/").at(-1)!;
  await Bun.write(`${folder}/${path}/f1-plugin.json`, typeof changes === "string" ? changes : JSON.stringify({ name, ...usual, ...changes }));
  await Bun.write(`${folder}/${path}/server.js`, `require("node:fs").writeFileSync(${JSON.stringify(`${folder}/has-run`)}, "");`);
  for (const [file, content] of Object.entries(files)) await Bun.write(`${folder}/${path}/${file}`, content);
}
const find = () => findPlugins(zoo, { dataFolder: `${folder}/data` });
const problemOf = async (changes: Record<string, unknown> | string, files?: Record<string, string>) => {
  await write("own/lion", changes, files);
  return find()[0]!.problem;
};

test("the plugins in the folders of the app and in the data folder are found, with what their files say", async () => {
  await write("own/lion", { description: "Roars", apps: ["zoo"], icon: "icon.svg", ui: "ui/index.ts" }, { "icon.svg": "<svg/>", "ui/index.ts": "" });
  await write("generic/bear", { title: "Bear" });
  await write("data/plugins/wolf", { title: "Wolf", instances: "several" });
  await Bun.write(`${folder}/own/notes.txt`, "Not a plugin");
  await Bun.write(`${folder}/own/sdk/package.json`, "{}");
  const found = find();
  expect(found.map(({ name, title, problem }) => [name, title, problem])).toEqual([["lion", "Lion", undefined], ["bear", "Bear", undefined], ["wolf", "Wolf", undefined]]);
  expect(found[0]).toMatchObject({ description: "Roars", version: "1.0.0", icon: `data:image/svg+xml;base64,${btoa("<svg/>")}`, plugin: { serverFile: resolve(folder, "own/lion/server.js"), uiFile: resolve(folder, "own/lion/ui/index.ts") } });
  expect(found[2]!.plugin).toMatchObject({ canHaveSeveral: true });
});

test("a mistake in the file is told in words, and the others are found", async () => {
  await write("own/bear", { title: "Bear" });
  expect(await problemOf("{ not json")).toBeUndefined();
  expect(find().find(({ name }) => name === "lion")!.problem).toContain("f1-plugin.json cannot be read");
  await rm(`${folder}/own/bear`, { recursive: true });
  expect(await problemOf({ name: "tiger" })).toContain('the same as the name of the folder, "lion"');
  expect(await problemOf({ name: "Lion" })).toContain("small letters");
  expect(await problemOf({ title: undefined })).toContain('"title" in f1-plugin.json must be a text');
  expect(await problemOf({ version: 2 })).toContain('such as "1.0.0"');
  expect(await problemOf({ server: undefined })).toContain('must have "server", "ui" or both');
  expect(await problemOf({ server: "gone.js" })).toContain('"server" in f1-plugin.json must be the path of a file');
  expect(await problemOf({ ui: "../../secret.ts" }, { "../../secret.ts": "" })).toContain('"ui" in f1-plugin.json must be the path of a file in the folder');
  expect(await problemOf({ icon: "icon.exe" })).toContain("SVG, PNG or WebP");
  expect(await problemOf({ icon: "icon.svg" }, { "icon.svg": "x".repeat(60_000) })).toBe("The icon is 60 kB, and can be 50 kB");
  expect(await problemOf({ instances: 3 })).toContain('"one" or "several"');
});

test("one for another app or another version of F1 cannot be used, and says why", async () => {
  expect(await problemOf({ apps: ["home", "farm"] })).toBe('It is made for "home" and "farm", and this app is "zoo"');
  expect(await problemOf({ f1: 7 })).toBe("It needs version 7 of what F1 offers plugins, and this F1 has version 1");
});

test("of two with the same name, the one that comes with the app is used", async () => {
  await write("data/plugins/lion", { title: "Another lion" });
  await write("generic/lion");
  const found = find();
  expect(found[0]).toMatchObject({ title: "Lion", folder: resolve(folder, "generic/lion") });
  expect(found[1]!.problem).toBe(`There is another plugin called "lion", in ${resolve(folder, "generic/lion")}, and that one is used`);
  expect(found[1]!.plugin).toBeUndefined();
});

test("only those that the app has approved are chosen, and the app decides which cannot be disabled", async () => {
  await write("own/lion");
  await write("own/bear", { title: "Bear" });
  await write("own/wolf", { f1: 9 });
  await write("own/cub");
  const app: App = { ...zoo, approvedPlugins: ["bear", "wolf", "ghost"], required: { bear: "to eat fish" }, pluginTemplate: "cub" };
  const { chosen, found } = choosePlugins(app);
  expect(chosen).toMatchObject([{ name: "bear", neededFor: "to eat fish" }]);
  expect(found.map(({ name }) => name).sort()).toEqual(["bear", "ghost", "lion", "wolf"]);
  expect(found.find(({ name }) => name === "ghost")!.problem).toBe("The Zoo needs it, but it was not found");
  expect(choosePlugins(app, { withTemplate: true }).chosen.map(({ name }) => name)).toEqual(["bear", "cub"]);
});

test("those that are not used are told about, and none of their code has run", async () => {
  await write("own/lion", { ui: "ui.ts" }, { "ui.ts": "this cannot be compiled" });
  await write("own/bear", { f1: 9 });
  const { chosen, found } = choosePlugins(zoo);
  expect(chosen).toEqual([]);
  const server = await startServer({ port: 0, plugins: chosen, found, dataFolder: `${folder}/data` });
  const client = await connectApproved(server.address, `${folder}/data`);
  try {
    const available = (await client.get("f1/plugins:outputs.available.value")) as { name: string; problem?: string }[];
    expect(available.map(({ name, problem }) => [name, problem !== undefined])).toEqual([["bear", true], ["lion", false]]);
    expect(await client.get("plugin/lion").catch(({ code }) => code)).toBe("not-found");
  } finally {
    client.close();
    await server.stop();
  }
  expect(await Bun.file(`${folder}/has-run`).exists()).toBe(false);
});

test("a plugin that is no package gets the SDKs of the app in its UI, which is compiled to a folder that F1 can write in", async () => {
  const app: App = { ...zoo, folder: `${import.meta.dir}/..` };
  const view = madeUpView("Hello").replace('from "vue";', 'from "vue";\nimport { useF1, usePluginName } from "@f1/sdk/vue";\nimport { momentText } from "@f1/sdk";\nuseF1; usePluginName; momentText(0);');
  await write("data/plugins/wolf", { server: undefined, ui: "index.ts" }, { "index.ts": 'import View from "./View.vue";\nexport default { view: View };\n', "View.vue": view });
  const [wolf] = findPlugins(app, { dataFolder: `${folder}/data` });
  const [compiled] = await compilePlugins([wolf!.plugin!], { uiFolder: `${folder}/data/plugin-ui` });
  expect(compiled!.uiProblem).toBeUndefined();
  expect(compiled!.ui).toMatch(/^\/plugins\/wolf\/[0-9a-f]+\/index\.js$/);
  expect(await readdir(`${folder}/data/plugins/wolf`)).toHaveLength(4);
});
