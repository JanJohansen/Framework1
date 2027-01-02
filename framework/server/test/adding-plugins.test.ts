import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import type { FoundPlugin } from "@f1/core";
import type { Client, F1Error } from "@f1/sdk";
import type { App } from "../src/app.ts";
import { openCoreDb } from "../src/data-folder.ts";
import { pluginsInFolders } from "../src/plugin-folders.ts";
import { startServer, type Server } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";
import { madeUpView } from "../testing/made-up-plugin.ts";

/** An app with one plugin that it has approved, the lion, and one that it needs, the keeper. */
let zoo: App;
let folder: string;
let server: Server;
let administrator: Client;
const endings: (() => unknown)[] = [];

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-adding-plugins-`);
  endings.push(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  zoo = { name: "zoo", title: "The Zoo", shortTitle: "Zoo", folder: `${import.meta.dir}/..`, pluginFolders: [`${folder}/own`], approvedPlugins: ["lion", "keeper"], required: { keeper: "to feed the others" } };
  await write("own/lion");
  await write("own/keeper");
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

/** Writes a plugin whose server announces an object that is saved, and one that is not. */
async function write(path: string, changes: Record<string, unknown> = {}, files: Record<string, string> = {}) {
  const name = path.split("/").at(-1)!;
  await Bun.write(`${folder}/${path}/f1-plugin.json`, JSON.stringify({ name, title: name.toUpperCase(), version: "1.0.0", f1: 1, server: "server.ts", ...changes }));
  await Bun.write(`${folder}/${path}/server.ts`, `import(${JSON.stringify(pathToFileURL(`${import.meta.dir}/saving-plugin.ts`).href)});`);
  for (const [file, content] of Object.entries(files)) await Bun.write(`${folder}/${path}/${file}`, content);
}

const dataFolder = () => `${folder}/data`;

async function start({ uiFolder }: { uiFolder?: string } = {}) {
  server = await startServer({ port: 0, plugins: pluginsInFolders(zoo, { dataFolder: dataFolder(), uiFolder }), renamedPlugins: zoo.renamedPlugins, dataFolder: dataFolder() });
  endings.push(server.stop);
  administrator = await connectApproved(server.address, dataFolder());
  endings.push(administrator.close);
}

async function stop() {
  administrator.close();
  await server.stop();
}

/** What something is, as soon as it is as wanted. */
async function until<Value>(read: () => Promise<Value>, isWanted: (value: Value) => unknown): Promise<Value> {
  for (;;) {
    const value = await read();
    if (isWanted(value)) return value;
    await Bun.sleep(5);
  }
}

const get = (address: string): Promise<any> => administrator.get(address).catch(({ code }: F1Error) => code);
const available = async () => (await get("f1/plugins:outputs.available.value")) as FoundPlugin[];
const add = (name: string) => administrator.call("f1/plugins:calls.add", { name });
const remove = (name: string, forgetsSaved = false) => administrator.call(`plugin/${name}:calls.remove`, { forgetsSaved });
const find = () => administrator.call("f1/plugins:calls.find");
const isRunning = (name: string) => until(() => get(`${name}/saved:online`), (online) => online === true);
const isGone = (name: string) => until(() => get(`plugin/${name}`), (plugin) => plugin === "not-found");
const problemOf = (call: Promise<unknown>) => call.then(() => undefined, ({ message }: F1Error) => message);

test("a plugin that is put in the folder while F1 runs is found, added and run, and is there the next time", async () => {
  await start();
  expect(await available()).toEqual([]);
  await write("data/plugins/wolf", { description: "Howls" });
  await find();
  expect(await until(available, ({ length }) => length > 0)).toMatchObject([{ name: "wolf", title: "WOLF", description: "Howls", version: "1.0.0" }]);
  expect(await get("plugin/wolf")).toBe("not-found");
  await add("wolf");
  await isRunning("wolf");
  await until(available, ({ length }) => length === 0);
  expect(await get("plugin/wolf")).toMatchObject({ name: "WOLF", description: "Howls", outputs: { missing: { value: false }, disabled: { value: false } } });
  await stop();
  await start();
  await isRunning("wolf");
});

test("whoever looks for plugins is told what came of it, also when that is nothing", async () => {
  await start();
  expect(await find()).toEqual({ found: [], changed: [], gone: [] });
  await write("data/plugins/wolf");
  expect(await find()).toEqual({ found: ["WOLF"], changed: [], gone: [] });
  await write("data/plugins/wolf", { version: "1.1.0" });
  await rm(`${folder}/own/lion`, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  expect(await find()).toEqual({ found: [], changed: ["WOLF"], gone: ["LION"] });
});

test("the UI of one that is added is compiled in the data folder, and the page gets it", async () => {
  await write("data/plugins/wolf", { server: undefined, ui: "index.ts" }, { "index.ts": 'import View from "./View.vue";\nexport default { view: View };\n', "View.vue": madeUpView("Howl") });
  await start({ uiFolder: `${folder}/finished` });
  await add("wolf");
  const ui = await until(() => get("plugin/wolf:outputs.ui.value"), (address) => String(address).startsWith("/plugins/"));
  expect(await (await fetch(server.address + ui)).text()).toContain("Howl");
  expect(await Bun.file(`${dataFolder()}/plugin-ui${ui.slice("/plugins".length)}`).exists()).toBe(true);
});

test("one that cannot be used is not added, and nobody but an administrator can add one", async () => {
  await write("data/plugins/wolf", { f1: 9 });
  await write("data/plugins/bear");
  await start();
  expect(await problemOf(add("wolf"))).toStartWith('"WOLF" cannot be used. It needs version 9');
  expect(await problemOf(add("ghost"))).toBe('There is no plugin called "ghost" that can be added');
  const phone = await connectApproved(server.address, dataFolder(), "phone");
  endings.push(phone.close);
  await administrator.call("client/phone:calls.setAdministrator", { value: false });
  expect(await problemOf(phone.call("f1/plugins:calls.add", { name: "bear" }))).toContain("needs the access level Administer");
  // The name would let the plugin speak for that client, or the other way around.
  const other = await connectApproved(server.address, dataFolder(), "bear");
  endings.push(other.close);
  expect(await problemOf(add("bear"))).toBe('A client is called "bear" already, so a plugin cannot have the name');
});

test("a plugin that is removed stops and stays away, and what it has saved is there when it is added again", async () => {
  await start();
  await isRunning("lion");
  await administrator.patch("lion/saved", { userTags: { place: ["north"] } });
  await remove("lion");
  await isGone("lion");
  expect(await until(available, ({ length }) => length > 0)).toMatchObject([{ name: "lion" }]);
  expect(await get("lion/saved")).toMatchObject({ online: false, outputs: { first: { value: 1 } }, userTags: { place: ["north"] } });
  expect(await get("lion/passing")).toBe("not-found");
  // It would otherwise look like an ordinary client.
  expect(await get("client/lion")).toBe("not-found");
  await stop();

  await start();
  expect(await get("plugin/lion")).toBe("not-found");
  await add("lion");
  await isRunning("lion");
  expect(await get("lion/saved")).toMatchObject({ userTags: { place: ["north"] } });
});

const historyOf = async () => (await administrator.get("lion/saved:outputs.first" as string, { history: {} })).entries as readonly unknown[];

test("a plugin can be removed with all that it has saved", async () => {
  await start();
  await isRunning("lion");
  await administrator.patch("lion/saved", { userTags: { place: ["north"] }, recording: { all: true } });
  await isRunning("keeper");
  await administrator.patch("keeper/saved", { userTags: { place: ["south"] } });
  await until(historyOf, ({ length }) => length > 0);
  await remove("lion", true);
  await isGone("lion");
  expect(await get("lion/saved")).toBe("not-found");
  expect(await get("type/lion.saved@1")).toBe("not-found");
  await add("lion");
  await isRunning("lion");
  expect(await get("lion/saved")).not.toHaveProperty("userTags");
  expect(await get("lion/saved")).not.toHaveProperty("recording");
  expect(await historyOf()).toEqual([]);
  expect(await get("keeper/saved")).toMatchObject({ userTags: { place: ["south"] } });
});

test("a plugin that the app needs cannot be removed, and the refusal says why", async () => {
  await start();
  expect(await problemOf(remove("keeper"))).toBe('"KEEPER" cannot be removed, because it is needed to feed the others');
  expect(await get("plugin/keeper")).not.toHaveProperty("calls.remove");
});

test("a plugin whose folder is gone is missing, and goes on as it was when the folder is back", async () => {
  await start();
  await isRunning("lion");
  await administrator.call("plugin/keeper:calls.setDisabled", { value: true }).catch(() => {});
  await rename(`${folder}/own/lion`, `${folder}/lion-away`);
  await find();
  const missing = await until(() => get("plugin/lion"), ({ outputs }) => outputs.missing.value);
  expect(missing).toMatchObject({ name: "LION", outputs: { version: { value: "1.0.0" }, error: { value: ["Its folder is gone. What it has saved is kept, and it goes on when the folder is back"] } } });
  await until(() => get("lion/saved:online"), (online) => online === false);
  // Also when F1 is started without it, and it is then disabled.
  await stop();
  await start();
  expect(await get("plugin/lion:outputs.missing.value")).toBe(true);
  await administrator.call("plugin/lion:calls.setDisabled", { value: true });
  await rename(`${folder}/lion-away`, `${folder}/own/lion`);
  await find();
  expect(await until(() => get("plugin/lion"), ({ outputs }) => !outputs.missing.value)).toMatchObject({ outputs: { disabled: { value: true }, error: { value: [] } } });
  expect(await get("lion/saved:online")).toBe(false);
  await administrator.call("plugin/lion:calls.setDisabled", { value: false });
  await isRunning("lion");
});

test("a missing plugin can be removed", async () => {
  await start();
  await rm(`${folder}/own/lion`, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  await find();
  await until(() => get("plugin/lion"), ({ outputs }) => outputs.missing.value);
  await remove("lion");
  await isGone("lion");
  expect(await available()).toEqual([]);
});

test("one that got another version is started again with it", async () => {
  await start();
  await isRunning("lion");
  const before = await get("lion/saved:outputs.process.value");
  await write("own/lion", { version: "1.1.0" });
  await find();
  await until(() => get("plugin/lion:outputs.version.value"), (version) => version === "1.1.0");
  await until(() => get("lion/saved:outputs.process.value"), (now) => now !== before);
});

test("a home from before keeps those that are disabled, and what an app does not approve any more goes on", async () => {
  // As F1 saved it before it knew who had added what.
  const coreDb = openCoreDb(dataFolder());
  for (const [name, isDisabled] of [["lion", true], ["old", false]] as const) await coreDb.set({ id: `plugin/${name}`, data: { type: ["plugin@1"], persist: true, outputs: { disabled: { value: isDisabled } } }, from: "f1" });
  await coreDb.close();
  await start();
  expect(await get("plugin/lion:outputs.disabled.value")).toBe(true);
  expect(await get("plugin/old")).toBe("not-found");
  await administrator.call("plugin/lion:calls.setDisabled", { value: false });
  await isRunning("lion");
  await stop();

  zoo = { ...zoo, approvedPlugins: ["keeper"] };
  await start();
  await isRunning("lion");
});

test("a plugin that has got another name goes on with what it has saved, and is still disabled if it was", async () => {
  await start();
  await isRunning("lion");
  await administrator.patch("lion/saved", { userTags: { place: ["north"] } });
  await administrator.call("plugin/lion:calls.setDisabled", { value: true });
  await stop();

  await rm(`${folder}/own/lion`, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  await write("own/tiger");
  zoo = { ...zoo, approvedPlugins: ["tiger", "keeper"], renamedPlugins: { lion: "tiger" } };
  await start();
  expect(await get("plugin/lion")).toBe("not-found");
  expect(await get("plugin/tiger")).toMatchObject({ name: "TIGER", outputs: { disabled: { value: true }, missing: { value: false } } });
  expect(await get("tiger/saved")).toMatchObject({ online: false, outputs: { first: { value: 1 } }, userTags: { place: ["north"] } });
  await administrator.call("plugin/tiger:calls.setDisabled", { value: false });
  await isRunning("tiger");
});
