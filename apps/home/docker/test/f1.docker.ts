/**
 * Tries F1 and Caddy in containers, with the Compose files that homes get. Caddy makes the certificate itself here, since the real one needs a real domain.
 * F1 is started from a container that plays the server, with its folder in a volume, since the updater needs a folder with an address as on Linux.
 * The images are in a registry of the test instead of on GitHub.
 * It needs Docker, so it is run on its own with `bun run test:docker`
 * and is no part of `bun run verify`.
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { connect, type Client, type LiveObject } from "@f1/sdk";
import { startServer } from "@f1/server";
import { connectApproved, madeUpView } from "@f1/server/testing";

const root = resolve(import.meta.dir, "../../../..");
/** Two versions of F1, which are the same but for the commit that they say they are made from. */
const versions = ["a".repeat(40), "b".repeat(40)] as const;
const caddyImage = "f1-test-caddy";
/** As in the Compose files. Only the containers of the test look for it. */
const name = "f1.home.johansenweb.dk";
const project = `f1-test-${process.pid}`;
/** The container that plays the server, and the volume with its folder. */
const server = `${project}-server`;
const registry = `${project}-registry`;
let folder: string;
/** The folder of F1 on the server. */
let serverFolder: string;
let port: number;
/** The image of F1, without a version. */
let image: string;

/** Runs a command and gives what it printed. Fails with that when the command does. */
async function run(command: string[], cwd = folder): Promise<string> {
  const running = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe" });
  const [output, problem, exitCode] = await Promise.all([running.stdout.text(), running.stderr.text(), running.exited]);
  if (exitCode !== 0) throw new Error(`${command.join(" ")} ended with ${exitCode}\n${output}${problem}`);
  return output.trim();
}
const onServer = (...command: string[]) => run(["docker", "exec", server, ...command]);
const compose = (...given: string[]) => onServer("docker", "compose", "--project-name", project, ...given);
const composeCaddy = (...given: string[]) => run(["docker", "compose", "--project-name", `${project}-caddy`, ...given], `${folder}/caddy`);
/** That of F1 makes it, and that of Caddy expects it. */
const network = `${project}-proxy`;
const inContainer = (...command: string[]) => compose("exec", "-T", "f1", ...command);

/** Asks the updater as F1 does it, and gives why it failed. When it works, the container that asks is gone, which is told too. */
const askForVersion = (commit: string) =>
  inContainer("bun", "-e", `await (await import("/f1/framework/server/src/updater.ts")).updaterIn("/updater").start("${commit}").catch(({ message }) => console.log(message))`).catch(() => "F1 was stopped");

/** Makes this version the latest one in the registry. */
async function publish(version: string) {
  const tags = ["latest", version].map((tag) => `${image}:${tag}`);
  const labels = [`org.opencontainers.image.revision=${version}`, "org.opencontainers.image.source=https://github.com/JanJohansen/Framework1"];
  await run(["docker", "build", "--file", "apps/home/docker/f1/Dockerfile", "--build-arg", `F1_VERSION=${version}`, ...labels.flatMap((label) => ["--label", label]), ...tags.flatMap((tag) => ["--tag", tag]), "."], root);
  for (const tag of tags) await run(["docker", "push", "--quiet", tag]);
  // The server has to download it.
  await run(["docker", "rmi", ...tags]);
}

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

  const registryPort = await freePort();
  image = `localhost:${registryPort}/f1-test`;
  await run(["docker", "run", "--detach", "--rm", "--name", registry, "--publish", `127.0.0.1:${registryPort}:5000`, "registry:3"]);

  await run(["docker", "volume", "create", server]);
  serverFolder = await run(["docker", "volume", "inspect", server, "--format", "{{.Mountpoint}}"]);
  const socket = "/var/run/docker.sock:/var/run/docker.sock";
  await run(["docker", "run", "--detach", "--rm", "--init", "--name", server, "--volume", socket, "--volume", `${server}:${serverFolder}`, "--workdir", serverFolder, "docker:29.10.2-cli", "sleep", "infinity"]);
  await Bun.write(
    `${folder}/docker-compose.override.yml`,
    `services:
  f1:
    image: ${image}:latest
    restart: "no"
    ports: !override ["127.0.0.1:${port}:4100"]
  updater:
    restart: "no"
networks:
  proxy:
    name: ${network}
`,
  );
  await run(["docker", "cp", `${root}/apps/home/docker/f1/docker-compose.yml`, `${server}:${serverFolder}/docker-compose.yml`]);
  await run(["docker", "cp", `${folder}/docker-compose.override.yml`, `${server}:${serverFolder}/docker-compose.override.yml`]);

  const caddyFile = await Bun.file(`${root}/apps/home/docker/caddy/docker-compose.yml`).text();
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
  await Promise.all([publish(versions[0]), composeCaddy("build")]);
  await compose("up", "--detach");
  await composeCaddy("up", "--detach");
}, 600_000);

afterAll(async () => {
  await composeCaddy("down", "--volumes", "--timeout", "5");
  await compose("down", "--volumes", "--timeout", "5", "--rmi", "local").catch(console.error);
  await run(["docker", "stop", "--timeout", "1", server, registry]);
  await run(["docker", "volume", "rm", server]);
  await run(["docker", "rmi", `${image}:latest`]);
  await rm(folder, { recursive: true, force: true });
}, 60_000);

test("the page is served, and nothing is built when F1 starts", async () => {
  const page = await pageAnswers();
  expect(page.status).toBe(200);
  expect(await page.text()).toContain("<title>");
  const log = await compose("logs", "f1");
  expect(log).toContain("Home 1 is running");
  expect(log).not.toMatch(/Building|Compiling|could not/);
  // Those of the container lead nowhere from other devices.
  expect(log).not.toMatch(/On other devices.*\/\/172\./);
}, 60_000);

test("no secrets, data or history of Git are in the image, and F1 is not root", async () => {
  const files = (await run(["docker", "run", "--rm", `${image}:latest`, "ls", "-A", "/f1"])).split(/\s+/);
  expect(files).toContain("apps");
  expect(files.filter((file) => file === "data" || file.startsWith(".env") || file === ".git" || file === ".claude" || file === "docs" || file.endsWith(".md"))).toEqual([]);
  expect(await run(["docker", "run", "--rm", `${image}:latest`, "sh", "-c", "ls -d /f1/apps/*/data 2>/dev/null || true"])).toBe("");
  expect(await inContainer("id", "-u")).toBe("1000");
  expect(await inContainer("printenv", "F1_VERSION")).toBe(versions[0]);
}, 60_000);

test("ffmpeg is there for the players, and can fetch a radio station", async () => {
  const protocols = await inContainer("ffmpeg", "-hide_banner", "-protocols");
  for (const protocol of ["http", "https"]) expect(protocols).toContain(protocol);
  expect(await inContainer("ffmpeg", "-hide_banner", "-decoders")).toContain(" mp3 ");
}, 60_000);

test("the time is that of Denmark", async () => {
  expect(await inContainer("bun", "-e", "console.log(new Date(Date.UTC(2026, 0, 1, 2)).getHours(), new Date(Date.UTC(2026, 6, 1, 1)).getHours())")).toBe("3 3");
}, 60_000);

test("the settings of Caddy that homes get are right", async () => {
  const { configs } = Bun.YAML.parse(await Bun.file(`${root}/apps/home/docker/caddy/docker-compose.yml`).text()) as { configs: { caddyfile: { content: string } } };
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

test("what F1 on another computer has saved is moved here with its backups", async () => {
  const home = await startServer({ port: 0, plugins: [], dataFolder: `${folder}/home` });
  const atHome = await connectApproved(home.address, `${folder}/home`);
  await atHome.patch("policy/numbers", { userTags: { room: ["Kitchen"] } });
  // There is no backup of the history before something is recorded.
  await atHome.announce("lamp", { type: ["lamp@1"], definition: { outputs: { on: { portType: "state", valueType: "boolean@1", recording: true } } }, outputs: { on: { value: true } } });
  /** Lets this client use a file address of F1 once, as the page does it. */
  async function addressFor(client: Client, address: string, name: string, given: object) {
    const key = crypto.randomUUID() + crypto.randomUUID();
    await client.call(`f1/backup:calls.${name}`, { ...given, key });
    return `${address}/backups/${key}`;
  }
  const copies = new Map<string, Blob>();
  for (const part of ["framework1", "history"]) {
    const copy = await fetch(await addressFor(atHome, home.address, "prepareCopy", { part }));
    if (!copy.ok) throw new Error(await copy.text());
    copies.set(part, await copy.blob());
  }
  atHome.close();
  await home.stop();

  for (const [part, copy] of copies) {
    // Is approved again when F1 here knows only those from home.
    const browser = await connectBrowser();
    const address = `http://127.0.0.1:${port}`;
    const name = `${part === "history" ? "framework1-history" : part}-2026-12-28-120000-downloaded.sqlite`;
    const uploaded = await fetch(`${await addressFor(browser, address, "prepareUpload", {})}?name=${name}`, { method: "POST", body: copy });
    expect({ part, answer: await uploaded.text(), status: uploaded.status }).toEqual({ part, answer: "", status: 204 });
    await browser.call("f1/backup:calls.restore", { backup: name.replace("downloaded", "uploaded") });
    const restored = async () => ((await browser.get("f1/backup")) as LiveObject).outputs?.restored?.value as { part: string } | undefined;
    for (const until = Date.now() + 15_000; (await restored().catch(() => undefined))?.part !== part; await Bun.sleep(50)) {
      if (Date.now() > until) throw new Error(`The backup was not put back. ${await compose("logs", "f1")}`);
    }
    expect(((await browser.get("policy/numbers")) as LiveObject).userTags).toEqual({ room: ["Kitchen"] });
    browser.close();
  }
}, 60_000);

test("a plugin that is put in the data folder is added, and its UI is compiled in the container", async () => {
  const files = {
    "f1-plugin.json": JSON.stringify({ name: "greeting", title: "Greeting", version: "1.0.0", f1: 1, ui: "index.ts" }),
    "index.ts": 'import View from "./View.vue";\nexport default { view: View };\n',
    "View.vue": madeUpView("Hello"),
  };
  await inContainer("bun", "-e", `for (const [name, content] of Object.entries(${JSON.stringify(files)})) await Bun.write("/data/plugins/greeting/" + name, content);`);
  const administrator = await connectBrowser();
  await administrator.call("f1/plugins:calls.find");
  await administrator.call("f1/plugins:calls.add", { name: "greeting" });
  const plugin = administrator.subscribe("plugin/greeting:outputs");
  let shown: Record<string, { value?: unknown }> = {};
  for (const until = Date.now() + 40_000; !shown.ui && !(shown.error?.value as string[] | undefined)?.length && Date.now() < until; await Bun.sleep(100)) shown = (plugin.data as typeof shown | undefined) ?? {};
  administrator.close();
  expect(shown.error?.value).toEqual([]);
  expect(await (await fetch(`http://127.0.0.1:${port}${shown.ui!.value}`)).text()).toContain("Hello");
}, 60_000);

test("the plugins for agents are added, and an agent answers in the container, with a folder of its own and commands that cannot change F1", async () => {
  // The made-up model runs beside F1, and lets the agent use the command that it is told.
  const madeUpModel = `import { startMadeUpModel } from "/f1/plugins/model-providers/sdk/testing/made-up-model.ts"; startMadeUpModel(({ messages, last }) => (messages.at(-1).role === "tool" ? { says: last } : { uses: [{ tool: "run_command", given: { command: last } }] }), { port: 8890 });`;
  await compose("exec", "--detach", "f1", "bun", "-e", madeUpModel);
  const administrator = await connectBrowser();
  const call = (address: string, given: object = {}) => administrator.call(address, given as never) as Promise<string>;
  const until = async (what: string, isSo: () => Promise<unknown>) => {
    for (const end = Date.now() + 40_000; !(await isSo().catch(() => false)); await Bun.sleep(100)) if (Date.now() > end) throw new Error(`Waited for ${what}. ${await compose("logs", "f1")}`);
  };
  for (const name of ["model-providers", "simple-harness", "orchestrator"]) await call("f1/plugins:calls.add", { name });
  for (const id of ["model-providers/proxy", "simple-harness/type", "orchestrator/members"]) await until(id, async () => (await administrator.get(`${id}:online` as string)) === true);
  await call("model-providers/proxy:calls.create", { name: "Made up", address: "http://127.0.0.1:8890/v1" });
  const models = async () => (await administrator.get("simple-harness/type:outputs.models.value" as string)) as string[];
  await until("a model", async () => (await models()).length > 0);
  const command = "id -un; pwd; touch /f1/changed; touch notes.txt; ls";
  const definition = await call("orchestrator/definitions:calls.create", { name: "Helper", role: "", canDo: "", instructions: "", harness: "simple-harness", models: await models(), mode: "Manual" });
  const agent = await call("orchestrator/members:calls.create", { name: "House agent", definition });
  await until("the agent", async () => (await administrator.get(`${agent}:outputs.status.value` as string)) === "free");
  const answered: string[] = [];
  const answers = administrator.subscribe(`${agent}:outputs.answered` as string);
  answers.onEvent(({ data }) => answered.push(data as string));
  await answers.ready;
  await call(`${agent}:calls.send`, { text: command });
  // A command is asked about before it runs.
  await until("the question", async () => Object.keys(await administrator.get({ type: "orchestrator.question@1", online: true })).length === 1);
  const [question] = Object.keys(await administrator.get({ type: "orchestrator.question@1", online: true }));
  await call(`${question}:calls.answer`, { choice: "yes" });
  await until("the answer", async () => answered.length === 1);
  administrator.close();
  expect(answered[0]).toStartWith("bun\n/data/plugin-files/orchestrator/agents/member-1\nnotes.txt\n");
  expect(answered[0]).toContain("Permission denied");
}, 120_000);

test("the updater cannot be reached from the network, and F1 cannot reach Docker", async () => {
  const updater = await compose("ps", "--quiet", "updater");
  expect(await run(["docker", "inspect", updater, "--format", "{{.HostConfig.NetworkMode}} {{len .HostConfig.PortBindings}}"])).toBe("none 0");
  expect(await inContainer("sh", "-c", "ls /var/run/docker.sock 2>&1 || true")).toContain("No such file");
  expect(await inContainer("sh", "-c", "touch /updater/answered/state 2>&1 || true")).toContain("Read-only");
}, 60_000);

test("a version that cannot be fetched is told about, and F1 goes on", async () => {
  expect(await askForVersion("c".repeat(40))).toContain("not found");
  expect(await askForVersion("latest")).toBe("This is not the ID of a commit");
  expect((await pageAnswers()).status).toBe(200);
  expect(await inContainer("printenv", "F1_VERSION")).toBe(versions[0]);
}, 60_000);

test("the updater starts F1 with another version, and what F1 has saved is still there", async () => {
  await publish(versions[1]);
  const before = await run(["docker", "inspect", await compose("ps", "--quiet", "f1"), "--format", "{{.Image}}"]);
  expect(await askForVersion(versions[1])).toBe("F1 was stopped");

  let hasWaited = false;
  (await connectBrowser(() => (hasWaited = true))).close();
  expect(hasWaited).toBe(false);
  expect(await inContainer("printenv", "F1_VERSION")).toBe(versions[1]);
  // The old image is removed a moment later.
  for (const until = Date.now() + 15_000; Date.now() < until; await Bun.sleep(200)) {
    if (!(await run(["docker", "image", "inspect", before]).then(() => true, () => false))) break;
  }
  await expect(run(["docker", "image", "inspect", before])).rejects.toThrow("No such image");

  // The log has the output of the old version, the updater and the new version.
  const reader = await connectBrowser();
  const lines: { source: string; text: string }[] = [];
  (await reader.receiveStream("f1/log:outputs.lines")).onPiece(({ data }) => lines.push(...JSON.parse(new TextDecoder().decode(data))));
  const expected: [string, RegExp][] = [["f1/update", /^downloading$/], ["f1/update", /^Status: Downloaded newer image/], ["f1/app", /is stopping$/], ["f1/update", /^started$/], ["f1/app", /is running/]];
  const missing = () => expected.filter(([source, text]) => !lines.some((line) => line.source === source && text.test(line.text))).map(String);
  for (const until = Date.now() + 15_000; missing().length > 0 && Date.now() < until; await Bun.sleep(100));
  reader.close();
  expect(missing()).toEqual([]);
  expect(lines.filter(({ text }) => text === "started").length).toBe(1);
  expect(lines.filter(({ text }) => text.includes("Administrator code"))).toEqual([]);

  // Somebody who does it by hand gets the same, and F1 is not disturbed.
  const running = await compose("ps", "--quiet", "f1");
  await compose("up", "--detach");
  expect(await compose("ps", "--quiet", "f1")).toBe(running);
}, 180_000);

test("a version that is chosen in the Compose file is not replaced", async () => {
  await onServer("sed", "-i", `s/f1-test:latest/f1-test:${versions[1]}/`, "docker-compose.override.yml");
  expect(await askForVersion(versions[0])).toContain('Write "latest" there');
  expect(await inContainer("printenv", "F1_VERSION")).toBe(versions[1]);
}, 60_000);
