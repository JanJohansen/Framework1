/**
 * Tries F1 in a container, with the Compose file that homes get. It needs Docker, so it is run on its own with `bun run test:docker`
 * and is no part of `bun run verify`.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { connect } from "../../packages/sdk/src/index.ts";

const root = resolve(import.meta.dir, "../..");
const image = "f1-test";
const project = `f1-test-${process.pid}`;
let folder: string;
let port: number;

/** Runs a command and gives what it printed. Fails with that when the command does. */
async function run(command: string[], cwd = folder): Promise<string> {
  const running = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe" });
  const [output, problem, exitCode] = await Promise.all([running.stdout.text(), running.stderr.text(), running.exited]);
  if (exitCode !== 0) throw new Error(`${command.join(" ")} ended with ${exitCode}\n${output}${problem}`);
  return output.trim();
}
const compose = (...given: string[]) => run(["docker", "compose", "--project-name", project, ...given]);
const inContainer = (...command: string[]) => compose("exec", "-T", "f1", ...command);

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  const { port } = server.address() as { port: number };
  await new Promise((closed) => server.close(closed));
  return port;
}

async function pageAnswers(): Promise<Response> {
  const until = Date.now() + 30_000;
  while (true) {
    try {
      return await fetch(`http://127.0.0.1:${port}/`);
    } catch (error) {
      if (Date.now() > until) throw new Error(`F1 did not answer. ${await compose("logs", "f1")}`, { cause: error });
      await Bun.sleep(200);
    }
  }
}

beforeAll(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-docker-`);
  port = await freePort();
  await run(["docker", "build", "--file", "docker/f1/Dockerfile", "--build-arg", "F1_VERSION=made-up-version", "--tag", image, "."], root);
  await copyFile(`${root}/docker/f1/compose.yaml`, `${folder}/compose.yaml`);
  // A volume, since SQLite cannot rely on a folder that Windows shares with a container.
  await Bun.write(
    `${folder}/compose.override.yaml`,
    `services:
  f1:
    image: ${image}
    restart: "no"
    ports: !override ["127.0.0.1:${port}:4100"]
    volumes: !override ["data:/data"]
volumes:
  data:
`,
  );
  await compose("up", "--detach", "--no-build", "f1");
}, 600_000);

afterAll(async () => {
  await compose("down", "--volumes", "--timeout", "5");
  await rm(folder, { recursive: true, force: true });
}, 60_000);

test("the page is served, and nothing is built when F1 starts", async () => {
  const page = await pageAnswers();
  expect(page.status).toBe(200);
  expect(await page.text()).toContain("<title>");
  const log = await compose("logs", "f1");
  expect(log).toContain("Framework1 is running");
  expect(log).not.toMatch(/Building|Compiling|could not/);
  // Those of the container lead nowhere from other devices.
  expect(log).not.toMatch(/On other devices.*\/\/172\./);
}, 60_000);

test("no secrets, data or history of Git are in the image, and F1 is not root", async () => {
  const files = (await run(["docker", "run", "--rm", image, "ls", "-A", "/f1"])).split(/\s+/);
  expect(files).toContain("apps");
  expect(files.filter((file) => file === "data" || file.startsWith(".env") || file === ".git" || file === ".claude")).toEqual([]);
  expect(await inContainer("id", "-u")).toBe("1000");
  expect(await inContainer("printenv", "F1_VERSION")).toBe("made-up-version");
}, 60_000);

test("the time is that of Denmark", async () => {
  expect(await inContainer("bun", "-e", "console.log(new Date(Date.UTC(2026, 0, 1, 2)).getHours(), new Date(Date.UTC(2026, 6, 1, 1)).getHours())")).toBe("3 3");
}, 60_000);

test("an approved client is still approved when the container is replaced, and F1 ends by itself when it is stopped", async () => {
  await pageAnswers();
  const code = /Administrator code: (\S+)/.exec(await inContainer("bun", "run", "administrator-code"))![1]!;
  const settings = { url: `ws://127.0.0.1:${port}/f1`, name: "browser-1", secret: "made-up" };
  const first = await connect({ ...settings, onWaiting: (_, enter) => void enter(code) });
  await first.close();

  await compose("stop", "f1");
  expect(await compose("ps", "--all", "--format", "{{.ExitCode}}", "f1")).toBe("0");
  await compose("rm", "--force", "f1");
  await compose("up", "--detach", "--no-build", "f1");
  await pageAnswers();

  let hasWaited = false;
  const second = await connect({ ...settings, onWaiting: () => void (hasWaited = true) });
  expect(hasWaited).toBe(false);
  await second.close();
}, 120_000);
