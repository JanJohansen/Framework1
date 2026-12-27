import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { connect, type Client, type EnterAdministratorCode } from "@f1/sdk";
import { startServer, type Server } from "../src/server.ts";

const plugins = [{ name: "test", title: "Test plugin", serverFile: `${import.meta.dir}/test-plugin.ts` }];
const endings: (() => unknown)[] = [];

afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
});

let dataFolder: string;

beforeEach(async () => {
  dataFolder = await makeFolder();
});

/** A new folder that is removed after the test. */
async function makeFolder(): Promise<string> {
  const folder = await mkdtemp(`${tmpdir()}/f1-server-`);
  endings.push(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  return folder;
}

async function start(options: Partial<Parameters<typeof startServer>[0]> = {}): Promise<Server> {
  const server = await startServer({ port: 0, plugins: [], dataFolder, ...options });
  endings.push(server.stop);
  return server;
}

/** Connects as a user does it: the client waits, and the code comes from the command. */
async function connectTo(address: string): Promise<Client> {
  const enterCode = async (_: string, enterAdministratorCode: EnterAdministratorCode) => enterAdministratorCode(await runCodeCommand());
  const client = await connect({ url: address.replace("http", "ws"), name: "browser-1", secret: "made-up", onWaiting: enterCode });
  endings.push(client.close);
  return client;
}

/** Runs the command that prints an administrator code, in a process of its own. */
async function runCodeCommand(): Promise<string> {
  const program = `${import.meta.dir}/../src/administrator-code.ts`;
  const command = Bun.spawn([process.execPath, program], { env: { ...process.env, F1_DATA_FOLDER: dataFolder }, stdout: "pipe", stderr: "inherit" });
  const printed = await command.stdout.text();
  return printed.match(/[0-9A-Z]{4}-[0-9A-Z]{4}/)![0];
}

/** The process that the test plugin runs in, when it has announced its object. */
async function pluginProcess(browser: Client): Promise<number> {
  const id = browser.subscribe("test/process:outputs.id.value");
  while (typeof id.data !== "number") await Bun.sleep(5);
  return id.data;
}

function isRunning(processId: number): boolean {
  try {
    // Signal 0 only asks whether the process is there.
    return process.kill(processId, 0);
  } catch {
    return false;
  }
}

test("each installed plugin runs in a process of its own, and is an object owned by F1", async () => {
  const { address } = await start({ plugins });
  const browser = await connectTo(address);
  const processId = await pluginProcess(browser);
  expect(processId).not.toBe(process.pid);
  expect(isRunning(processId)).toBe(true);
  expect(await browser.get("plugin/test")).toMatchObject({ type: ["plugin@1"], name: "Test plugin", owner: "f1", online: true });
  expect(Object.keys(await browser.get({ type: "plugin@1" }))).toEqual(["plugin/test"]);
});

test("no plugin process is left when F1 stops", async () => {
  const server = await start({ plugins });
  const processId = await pluginProcess(await connectTo(server.address));
  await server.stop();
  expect(isRunning(processId)).toBe(false);
});

test("no plugin process is left when F1 is killed", async () => {
  const killed = Bun.spawn([process.execPath, `${import.meta.dir}/server-to-kill.ts`, dataFolder], { stdout: "pipe", stderr: "inherit" });
  const { value } = await killed.stdout.getReader().read();
  const processId = await pluginProcess(await connectTo(new TextDecoder().decode(value).trim()));
  killed.kill("SIGKILL");
  await killed.exited;
  while (isRunning(processId)) await Bun.sleep(5);
});

test("the page is served from the same address, and nothing else on the computer is", async () => {
  const folder = await makeFolder();
  await Bun.write(`${folder}/page/index.html`, "<p>The page</p>");
  await Bun.write(`${folder}/page/assets/index-1a2b.js`, "start()");
  await Bun.write(`${folder}/secret.txt`, "Not for others");
  const { address } = await start({ pageFolder: `${folder}/page` });

  const page = await fetch(address);
  expect(page.headers.get("content-type")).toContain("text/html");
  expect(await page.text()).toBe("<p>The page</p>");
  const script = await fetch(`${address}/assets/index-1a2b.js`);
  expect(script.headers.get("content-type")).toContain("javascript");
  for (const path of ["missing.js", "../secret.txt", "%2e%2e/secret.txt", "..%5csecret.txt", "..%2fsecret.txt", "assets"]) {
    expect((await fetch(`${address}/${path}`)).status).toBe(404);
  }
});

test("the page stays as it was when F1 started while a new version is made on the disk", async () => {
  const folder = await makeFolder();
  await Bun.write(`${folder}/page/index.html`, "<p>The page</p>");
  await Bun.write(`${folder}/page/assets/index-1a2b.js`, "start()");
  const { address } = await start({ pageFolder: `${folder}/page` });
  await rm(`${folder}/page`, { recursive: true });
  await Bun.write(`${folder}/page/index.html`, "<p>The next page</p>");
  expect(await (await fetch(address)).text()).toBe("<p>The page</p>");
  expect(await (await fetch(`${address}/assets/index-1a2b.js`)).text()).toBe("start()");
});

test("the page can be opened from other devices in the home, and a client there has to be approved", async () => {
  const folder = await makeFolder();
  await Bun.write(`${folder}/index.html`, "<p>The page</p>");
  const { address, networkAddresses } = await start({ pageFolder: folder });
  expect(new URL(address).hostname).toBe("localhost");
  for (const networkAddress of networkAddresses) {
    expect(await (await fetch(networkAddress)).text()).toBe("<p>The page</p>");
    await connectTo(networkAddress);
  }
});

test("an approval survives a restart of the server, also when it was killed", async () => {
  const program = [process.execPath, `${import.meta.dir}/server-to-kill.ts`, dataFolder];
  const killed = Bun.spawn(program, { stdout: "pipe", stderr: "inherit" });
  const { value } = await killed.stdout.getReader().read();
  await connectTo(new TextDecoder().decode(value).trim());
  killed.kill("SIGKILL");
  await killed.exited;

  const { address } = await start();
  const onWaiting = () => expect.unreachable("The client was approved before");
  const again = await connect({ url: address.replace("http", "ws"), name: "browser-1", secret: "made-up", onWaiting });
  endings.push(again.close);
});

test("the name of an installed plugin cannot be used by others", async () => {
  const { address } = await start({ plugins });
  const thief = connect({ url: address.replace("http", "ws"), name: "test", secret: "made-up" });
  expect(await thief.catch(({ code }) => code)).toBe("not-allowed");
});
