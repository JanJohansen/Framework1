import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import type { Client, F1Error } from "@f1/sdk";
import type { App } from "../src/app.ts";
import { pluginsInFolders } from "../src/plugin-folders.ts";
import { startServer, type Server } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";
import { madeUpView } from "../testing/made-up-plugin.ts";

/** An app with the lion, of which there can be several, and the bear, of which there can be only one. */
let zoo: App;
let folder: string;
let server: Server;
let administrator: Client;
const endings: (() => unknown)[] = [];

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-plugin-instances-`);
  endings.push(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  zoo = { name: "zoo", title: "The Zoo", shortTitle: "Zoo", folder: `${import.meta.dir}/..`, pluginFolders: [`${folder}/own`], approvedPlugins: ["lion", "bear"] };
  await write("lion", { title: "Lion", instances: "several", ui: "index.ts" });
  await write("bear", { title: "Bear" });
  await start();
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

async function write(name: string, changes: Record<string, unknown>) {
  await Bun.write(`${folder}/own/${name}/f1-plugin.json`, JSON.stringify({ name, version: "1.0.0", f1: 1, server: "server.ts", ...changes }));
  await Bun.write(`${folder}/own/${name}/server.ts`, `import(${JSON.stringify(pathToFileURL(`${import.meta.dir}/configured-plugin.ts`).href)});`);
  await Bun.write(`${folder}/own/${name}/index.ts`, 'import View from "./View.vue";\nexport default { view: View };\n');
  await Bun.write(`${folder}/own/${name}/View.vue`, madeUpView("Roar"));
}

async function start() {
  const dataFolder = `${folder}/data`;
  server = await startServer({ port: 0, plugins: pluginsInFolders(zoo, { dataFolder, uiFolder: `${folder}/finished` }), dataFolder });
  endings.push(server.stop);
  administrator = await connectApproved(server.address, dataFolder);
  endings.push(administrator.close);
}

async function until<Value>(read: () => Promise<Value>, isWanted: (value: Value) => unknown): Promise<Value> {
  for (;;) {
    const value = await read();
    if (isWanted(value)) return value;
    await Bun.sleep(5);
  }
}

const get = (address: string): Promise<any> => administrator.get(address).catch(({ code }: F1Error) => code);
const add = (name: string, title = "Lion in the south", plugin = "lion") => administrator.call(`plugin/${plugin}:calls.addInstance`, { name, title });
const isRunning = (name: string) => until(() => get(`${name}/den:online`), (online) => online === true);
const isGone = (name: string) => until(() => get(`plugin/${name}`), (plugin) => plugin === "not-found");
const problemOf = (call: Promise<unknown>) => call.then(() => undefined, ({ message }: F1Error) => message);

test("another instance is a program of its own with its own objects and configuration, and the types and the UI are those of the plugin", async () => {
  await isRunning("lion");
  await add("lion-south");
  await isRunning("lion-south");
  const [first, second] = [await get("plugin/lion"), await get("plugin/lion-south")];
  expect(second).toMatchObject({ name: "Lion in the south", outputs: { instanceOf: { value: { name: "lion", title: "Lion" } }, version: { value: "1.0.0" }, error: { value: [] } } });
  expect(first.outputs).not.toHaveProperty("instanceOf");
  expect(second.outputs.ui.value).toBe(first.outputs.ui.value);
  expect(await get("lion-south/den")).toMatchObject({ type: expect.arrayContaining(["lion.den@1"]), owner: "lion-south" });
  expect(await get("lion-south/den:outputs.process.value")).not.toBe(await get("lion/den:outputs.process.value"));

  await administrator.patch("lion-south/den", { config: { size: 7 } });
  await until(() => get("lion-south/den:outputs.size.value"), (size) => size === 7);
  expect(await get("lion/den:outputs.size.value")).toBe(1);
});

test("an instance is disabled and removed by itself, and is there when F1 is started again", async () => {
  // One that is stopped before it has announced its object has none that can be offline.
  await isRunning("lion");
  await add("lion-south");
  await isRunning("lion-south");
  await administrator.call("plugin/lion:calls.setDisabled", { value: true });
  await until(() => get("lion/den:online"), (online) => online === false);
  administrator.close();
  await server.stop();
  await start();
  await isRunning("lion-south");
  expect(await get("plugin/lion:outputs.disabled.value")).toBe(true);
  // The type is still used by the other one.
  await administrator.call("plugin/lion:calls.remove", {});
  await isGone("lion");
  expect(await get("type/lion.den@1")).toMatchObject({ persist: true });
  await administrator.patch("lion-south/den", { config: { size: 7 } });
  await until(() => get("lion-south/den:outputs.size.value"), (size) => size === 7);
  await administrator.call("plugin/lion-south:calls.remove", {});
  await isGone("lion-south");
  // It is only an instance, so it is not among the plugins that can be added.
  expect((await until(() => get("f1/plugins:outputs.available.value"), ({ length }) => length > 0)).map(({ name }: { name: string }) => name)).toEqual(["lion"]);
  // What it has saved is there again.
  await administrator.call("f1/plugins:calls.add", { name: "lion" });
  await isRunning("lion");
  await add("lion-south", "Lion again");
  await isRunning("lion-south");
  await until(() => get("lion-south/den:outputs.size.value"), (size) => size === 7);
});

test("an instance decides about the types of its plugin as the plugin itself does", async () => {
  await isRunning("lion");
  await administrator.call("plugin/lion:calls.remove", { forgetsSaved: true });
  await isGone("lion");
  await until(() => get("type/lion.den@1"), (type) => type === "not-found");
  await administrator.call("f1/plugins:calls.add", { name: "lion" });
  await until(() => get("plugin/lion:calls.addInstance"), (call) => call !== undefined && call !== "not-found");
  await add("lion-south");
  await isRunning("lion-south");
  // The configured plugin sends a description that has the name of whoever sent it last.
  await until(() => get("type/lion.den@1:description"), (description) => typeof description === "string");
  await administrator.call("plugin/lion:calls.setDisabled", { value: true });
  await administrator.call("plugin/lion-south:calls.setDisabled", { value: true });
  await administrator.call("plugin/lion-south:calls.setDisabled", { value: false });
  await until(() => get("type/lion.den@1:description"), (description) => description === "Sent by lion-south");
});

test("a name that something else has cannot be used, and neither can a plugin that there is only one of", async () => {
  expect(await problemOf(add("bear"))).toBe('There is a plugin called "bear" already');
  expect(await problemOf(add("lion"))).toBe('There is a plugin called "lion" already');
  expect(await problemOf(add("browser-1"))).toBe('A client is called "browser-1" already, so a plugin cannot have the name');
  expect(await problemOf(add("Lion 2"))).toContain("small letters");
  expect(await problemOf(add("client"))).toContain("is used by Framework1 itself");
  expect(await problemOf(add("lion-south", " "))).toBe("It must have a title");
  expect(await problemOf(add("bear-2", "Bear", "bear"))).toBe('There can be only one "Bear"');
  expect(await get("plugin/bear:calls")).not.toHaveProperty("addInstance");
  await add("lion-south");
  expect(await problemOf(add("lion-south"))).toBe('There is a plugin called "lion-south" already');
  const phone = await connectApproved(server.address, `${folder}/data`, "phone");
  endings.push(phone.close);
  await administrator.call("client/phone:calls.setAdministrator", { value: false });
  expect(await problemOf(phone.call("plugin/lion:calls.addInstance", { name: "lion-2", title: "Lion" }))).toContain("needs the access level Administer");
});

test("when the folder is gone, all instances are missing", async () => {
  await add("lion-south");
  await isRunning("lion-south");
  await rm(`${folder}/own/lion/f1-plugin.json`);
  await administrator.call("f1/plugins:calls.find");
  for (const name of ["lion", "lion-south"]) await until(() => get(`plugin/${name}:outputs.missing.value`), (isMissing) => isMissing === true);
  expect(await get("plugin/lion-south")).toMatchObject({ name: "Lion in the south", outputs: { instanceOf: { value: { name: "lion" } } } });
});
