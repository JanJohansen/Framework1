import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import type { Client } from "@f1/sdk";
import { startServer, type Server } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

let dataFolder: string;
let server: Server;
let administrator: Client;

beforeEach(async () => {
  dataFolder = await mkdtemp(`${tmpdir()}/f1-plugin-files-`);
  await start();
});
afterEach(async () => {
  await stop();
  await rm(dataFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});

async function start() {
  const plugins = ["bear", "fox"].map((name) => ({ name, title: name, serverFile: `${import.meta.dir}/filing-plugin.ts` }));
  server = await startServer({ port: 0, plugins, dataFolder });
  administrator = await connectApproved(server.address, dataFolder);
}
async function stop() {
  administrator.close();
  await server.stop();
}

/** The folder that the plugin has been given, when it has been started so many times. */
async function folderOf(name: string, starts: number): Promise<string> {
  const files = administrator.subscribe(`${name}/files:outputs`);
  while ((files.data as { starts?: { value: number } } | undefined)?.starts?.value !== starts) await Bun.sleep(2);
  const { folder } = files.data as unknown as { folder: { value: string } };
  files.cancel();
  return folder.value;
}

test("each plugin has a folder for files of its own, which is there the next time", async () => {
  const [bear, fox] = [await folderOf("bear", 1), await folderOf("fox", 1)];
  expect(bear).not.toBe(fox);
  await stop();
  await start();
  expect(await folderOf("bear", 2)).toBe(bear);
});

test("the files go only when a plugin is removed with all that it has saved", async () => {
  const [bear, fox] = [await folderOf("bear", 1), await folderOf("fox", 1)];
  await administrator.call("plugin/bear:calls.remove", { forgetsSaved: false });
  await administrator.call("plugin/fox:calls.remove", { forgetsSaved: true });
  while (existsSync(fox)) await Bun.sleep(5);
  expect(existsSync(`${bear}/starts.txt`)).toBe(true);
});
