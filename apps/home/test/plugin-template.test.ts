import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { compilePlugins, pluginsOf, startServer, type PluginPackage } from "@f1/server";
import { connectApproved } from "@f1/server/testing";
import home1 from "../src/app.ts";

const endings: (() => unknown)[] = [];
let folder: string;
const pluginTemplate = pluginsOf(home1, { withTemplate: true }).find(({ name }) => name === home1.pluginTemplate)!;
const templateFolder = pluginTemplate.serverFile!.replaceAll("\\", "/").replace(/\/src\/.*/, "");

beforeEach(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-plugin-template-`);
  endings.push(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
});

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

/** Does what the guide for plugin developers says: copies the folder, and replaces the name in all files. */
async function copyAs(name: string): Promise<PluginPackage> {
  const copy = `${folder}/${name}`;
  for await (const path of new Bun.Glob("**/*").scan({ cwd: templateFolder })) {
    if (path.includes("node_modules")) continue;
    await Bun.write(`${copy}/${path}`, (await Bun.file(`${templateFolder}/${path}`).text()).replaceAll("plugin-template", name));
  }
  // As `bun install` does it.
  await symlink(`${templateFolder}/node_modules`, `${copy}/node_modules`, "junction");
  return { name, title: "My plugin", serverFile: `${copy}/src/plugin-server/main.ts`, uiFile: `${copy}/src/ui/index.ts` };
}

test("a copy of the plugin template with another name works as it is, beside the template itself", async () => {
  const uiFolder = `${folder}/finished`;
  const plugins = await compilePlugins([pluginTemplate, await copyAs("my-plugin")], { uiFolder });
  expect(plugins.map(({ uiProblem }) => uiProblem)).toEqual([undefined, undefined]);

  const dataFolder = `${folder}/data`;
  const server = await startServer({ port: 0, plugins, dataFolder, uiFolder });
  endings.push(server.stop);
  const browser = await connectApproved(server.address, dataFolder);
  endings.push(browser.close);
  for (const name of ["plugin-template", "my-plugin"]) {
    for (const object of ["tank", "bell"]) while ((await browser.get(`${name}/${object}:online`).catch(() => false)) !== true) await Bun.sleep(5);
    expect((await browser.get(`${name}/tank`)).type).toEqual([`${name}.tank@1`]);
    expect(await browser.get(`plugin/${name}:outputs.error.value`).catch(() => [])).toEqual([]);
  }
});

test("the plugin template has nothing about homes, and uses only types of its own", async () => {
  const words = /\b(home|house|room|lamp|light|door|heat|kitchen|floor|thermostat)s?\b/i;
  const found: string[] = [];
  for await (const path of new Bun.Glob("{src,test}/**/*").scan({ cwd: templateFolder })) {
    const text = await Bun.file(`${templateFolder}/${path}`).text();
    if (words.test(text)) found.push(`${path}: ${words.exec(text)![0]}`);
  }
  expect(found).toEqual([]);
});
