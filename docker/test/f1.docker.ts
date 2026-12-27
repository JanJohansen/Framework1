/**
 * Tries F1 and Caddy in containers, with the Compose files that homes get. Caddy makes the certificate itself here, since the real one needs a real domain.
 * It needs Docker, so it is run on its own with `bun run test:docker`
 * and is no part of `bun run verify`.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { connect, type Client } from "../../packages/sdk/src/index.ts";
import { serveSource, type ServedSource } from "./serve-source.ts";

const root = resolve(import.meta.dir, "../..");
const image = "f1-test";
const caddyImage = "f1-test-caddy";
/** As in the Compose files. Only the containers of the test look for it. */
const name = "f1.home.johansenweb.dk";
const project = `f1-test-${process.pid}`;
let folder: string;
let port: number;
let source: ServedSource;

/** Runs a command and gives what it printed. Fails with that when the command does. */
async function run(command: string[], cwd = folder): Promise<string> {
  // Compose on Windows would otherwise look for the address of a repo among the files, and fail. On Linux, both ways work.
  const env = { ...process.env, ...(process.platform === "win32" && { COMPOSE_BAKE: "false" }) };
  const running = Bun.spawn(command, { cwd, env, stdout: "pipe", stderr: "pipe" });
  const [output, problem, exitCode] = await Promise.all([running.stdout.text(), running.stderr.text(), running.exited]);
  if (exitCode !== 0) throw new Error(`${command.join(" ")} ended with ${exitCode}\n${output}${problem}`);
  return output.trim();
}
const compose = (...given: string[]) => run(["docker", "compose", "--project-name", project, ...given]);
const composeCaddy = (...given: string[]) => run(["docker", "compose", "--project-name", `${project}-caddy`, ...given], `${folder}/caddy`);
/** That of F1 makes it, and that of Caddy expects it. */
const network = `${project}-proxy`;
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

/** Connects as a browser that has been approved with a code from the command. `onWaiting` is told when it was not approved already. */
async function connectBrowser(onWaiting?: () => void): Promise<Client> {
  await pageAnswers();
  return connect({
    url: `ws://127.0.0.1:${port}/f1`,
    name: "browser-1",
    secret: "made-up",
    async onWaiting(_, enter) {
      onWaiting?.();
      await enter(/Administrator code: (\S+)/.exec(await inContainer("bun", "run", "administrator-code"))![1]!);
    },
  });
}

beforeAll(async () => {
  folder = await mkdtemp(`${tmpdir()}/f1-docker-`);
  port = await freePort();
  source = await serveSource(root, `${folder}/source`);

  await copyFile(`${root}/docker/f1/docker-compose.yml`, `${folder}/docker-compose.yml`);
  await Bun.write(`${folder}/.env`, `GITHUB_TOKEN=${source.token}`);
  // A volume, since SQLite cannot rely on a folder that Windows shares with a container. Docker makes it for root, as it does with a folder.
  await Bun.write(
    `${folder}/docker-compose.override.yml`,
    `services:
  f1:
    image: ${image}
    build:
      context: ${source.address}
    restart: "no"
    ports: !override ["127.0.0.1:${port}:4100"]
    volumes: !override ["data:/data"]
  folder:
    volumes: !override [{ type: volume, source: data, target: /data, volume: { nocopy: true } }]
volumes:
  data:
networks:
  proxy:
    name: ${network}
`,
  );

  const caddyFile = await Bun.file(`${root}/docker/caddy/docker-compose.yml`).text();
  await Bun.write(`${folder}/caddy/docker-compose.yml`, caddyFile.replace(/^( +)tls \{[^]*?^\1\}/m, "$1tls internal"));
  await Bun.write(`${folder}/caddy/.env`, "DESEC_TOKEN=made-up");
  // Others on the network find Caddy by the name, as the router does it at home.
  await Bun.write(
    `${folder}/caddy/docker-compose.override.yml`,
    `services:
  caddy:
    image: ${caddyImage}
    restart: "no"
    ports: !reset []
    volumes: !reset []
    networks: !override
      proxy:
        aliases: [${name}]
networks:
  proxy:
    name: ${network}
`,
  );
  await Promise.all([compose("up", "--detach", "--build"), composeCaddy("build")]);
  await composeCaddy("up", "--detach");
}, 600_000);

afterAll(async () => {
  source.stop();
  await composeCaddy("down", "--volumes", "--timeout", "5");
  await compose("down", "--volumes", "--timeout", "5");
  await rm(folder, { recursive: true, force: true });
}, 60_000);

test("the source is only given to whoever has the token, and the token is not in the image", async () => {
  expect((await fetch(`${source.address.replace("host.docker.internal", "127.0.0.1").replace(/#.*/, "")}/info/refs?service=git-upload-pack`)).status).toBe(401);
  expect(source.fetches()).toBeGreaterThan(0);
  expect(await run(["docker", "history", "--no-trunc", image])).not.toContain(source.token);
  expect(await run(["docker", "inspect", image])).not.toContain(source.token);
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
  expect(files.filter((file) => file === "data" || file.startsWith(".env") || file === ".git" || file === ".claude" || file === "docs" || file.endsWith(".md"))).toEqual([]);
  expect(await inContainer("id", "-u")).toBe("1000");
}, 60_000);

test("the time is that of Denmark", async () => {
  expect(await inContainer("bun", "-e", "console.log(new Date(Date.UTC(2026, 0, 1, 2)).getHours(), new Date(Date.UTC(2026, 6, 1, 1)).getHours())")).toBe("3 3");
}, 60_000);

test("the settings of Caddy that homes get are right", async () => {
  const { configs } = Bun.YAML.parse(await Bun.file(`${root}/docker/caddy/docker-compose.yml`).text()) as { configs: { caddyfile: { content: string } } };
  await Bun.write(`${folder}/Caddyfile`, configs.caddyfile.content);
  const mounted = `${folder}/Caddyfile:/etc/caddy/Caddyfile:ro`;
  await run(["docker", "run", "--rm", "--env", "DESEC_TOKEN=made-up", "--volume", mounted, caddyImage, "caddy", "validate", "--config", "/etc/caddy/Caddyfile"]);
}, 60_000);

test("F1 is opened with HTTPS through Caddy, and knows where a browser is", async () => {
  const administrator = await connectBrowser();
  const seen = inContainer(
    "bun",
    "-e",
    `const tls = { rejectUnauthorized: false };
    const page = await fetch("https://${name}/", { tls });
    const plain = await fetch("http://${name}/", { redirect: "manual" });
    const socket = new WebSocket("wss://${name}/f1", { tls, headers: { origin: "https://${name}", "x-forwarded-for": "10.1.2.3" } });
    await new Promise((opened, failed) => { socket.onopen = opened; socket.onerror = () => failed(new Error("not let in")); });
    socket.send(JSON.stringify({ op: "hello", protocol: [1], name: "tablet", secret: "made-up", code: "123 456" }));
    await new Promise((answered) => (socket.onmessage = answered));
    console.log(JSON.stringify({ page: page.status, title: (await page.text()).includes("<title>"), leadsTo: plain.headers.get("location") }));
    setTimeout(() => process.exit(0), 5000);`,
  ).catch(String);
  // F1 forgets a client that waits as soon as it is gone, so it is looked at meanwhile.
  let shown: unknown;
  for (const until = Date.now() + 15_000; shown === undefined && Date.now() < until; await Bun.sleep(100)) {
    shown = await administrator.get("client/tablet:outputs.networkAddress.value").catch(() => undefined);
  }
  administrator.close();
  expect(await seen).toContain(JSON.stringify({ page: 200, title: true, leadsTo: `https://${name}/` }));
  const [own, ofCaddy] = await Promise.all([inContainer("hostname", "-i"), composeCaddy("exec", "-T", "caddy", "hostname", "-i")]);
  expect({ shown, isCaddy: shown === ofCaddy }).toEqual({ shown: own, isCaddy: false });
}, 60_000);

test("F1 goes on when Caddy is stopped", async () => {
  await composeCaddy("stop");
  expect((await pageAnswers()).status).toBe(200);
}, 60_000);

test("an approved client is still approved when the container is replaced, and F1 ends by itself when it is stopped", async () => {
  (await connectBrowser()).close();

  await compose("stop", "f1");
  expect(await compose("ps", "--all", "--format", "{{.ExitCode}}", "f1")).toBe("0");
  await compose("rm", "--force", "f1");
  await compose("up", "--detach", "f1");

  let hasWaited = false;
  (await connectBrowser(() => (hasWaited = true))).close();
  expect(hasWaited).toBe(false);
}, 120_000);
