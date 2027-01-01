import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { readLines, type LogLine } from "@f1/core";
import type { Client } from "@f1/sdk";
import { keepRunning, restartCode } from "../src/keep-running.ts";
import { openLogFile } from "../src/log-file.ts";
import { installPackages } from "../src/updates.ts";
import { startServer } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

// What F1 and its plugins write is kept by the supervisor, and is an output of `f1/app`.
let folder: string;
const endings: (() => unknown)[] = [];
beforeEach(async () => void (folder = await mkdtemp(`${tmpdir()}/f1-log-`)));
afterEach(async () => {
  for (const end of endings.splice(0).reverse()) await end();
  await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 });
});
async function until(isTrue: () => unknown) {
  while (!(await isTrue())) await Bun.sleep(5);
}
const shown = (lines: readonly LogLine[]) => lines.map(({ source, isError, text }) => `${source}${isError ? " !" : ""} ${text}`);
const supervisorFile = JSON.stringify(Bun.fileURLToPath(import.meta.resolve("../src/supervisor.ts")));

test("a process is read line by line, also when it shows its progress, and wherever its pieces end", async () => {
  const lines: string[] = [];
  const pieces = ["one\ntw", "o\r", "\nthree\rfo", "ur\n\nfive\r"];
  await readLines(new ReadableStream({ start: (to) => (pieces.forEach((piece) => to.enqueue(new TextEncoder().encode(piece))), to.close()) }), (line) => lines.push(line));
  expect(lines).toEqual(["one", "two", "three", "four", "", "five"]);
  await readLines(new Blob(["a".repeat(9000)]).stream(), (line) => lines.push(line));
  expect(lines.slice(6).map(({ length }) => length)).toEqual([4000, 4000, 1000]);
});

test("the log is there after a restart of the computer, with only the latest lines, also when the last one is half written", async () => {
  const file = `${folder}/log/f1.jsonl`;
  const first = openLogFile(file, 3);
  for (let number = 1; number <= 8; number++) first.add({ ts: number, source: "f1/app", isError: false, text: String(number) });
  expect(first.latest().map(({ text }) => text)).toEqual(["6", "7", "8"]);
  expect((await readFile(file, "utf8")).trim().split("\n").length).toBeLessThanOrEqual(6);
  await Bun.write(file, `${await readFile(file, "utf8")}{"ts":9,"sou`);
  expect(openLogFile(file, 3).latest().map(({ text }) => text)).toEqual(["6", "7", "8"]);
});

test("the supervisor keeps what F1 wrote before it failed, and gives it to the next one", async () => {
  await Bun.write(`${folder}/f1.ts`, `import { existsSync, writeFileSync } from "node:fs";
    import { findSupervisor } from ${supervisorFile};
    const runs = ${JSON.stringify(`${folder}/runs`)};
    if (!existsSync(runs)) { writeFileSync(runs, ""); console.log("\\u001b[31mfirst\\u001b[0m"); process.exit(${restartCode}); }
    const supervisor = await findSupervisor();
    writeFileSync(${JSON.stringify(`${folder}/seen.json`)}, JSON.stringify({ lines: supervisor.log.latest(), variable: process.env.F1_HAS_LOG ?? null }));
    // Put together here, since Bun shows these lines themselves when the program fails.
    supervisor.show(["the secret", "code"].join(" "));
    supervisor.write({ source: "plugin/lamp", isError: true, text: "it is dark" });
    throw new Error("F1 has failed");`);
  const log = openLogFile(`${folder}/f1.jsonl`);
  expect(await keepRunning(`${folder}/f1.ts`, [], log).ended).toBe(1);
  const { lines, variable } = await Bun.file(`${folder}/seen.json`).json();
  expect(shown(lines)).toEqual(["f1/app first"]);
  expect(variable).toBeNull();
  const all = shown(log.latest());
  expect(all).toContain("plugin/lamp ! it is dark");
  expect(all.some((line) => line.startsWith("f1/app !") && line.includes("F1 has failed"))).toBe(true);
  expect(all.join("\n")).not.toContain("secret code");
  expect(log.latest().every(({ ts }) => Math.abs(Date.now() - ts) < 600_000)).toBe(true);
});

test("each start begins with a line of its own, and says which command gives an administrator code", async () => {
  // Those of the developer, which may be in `.env`, must not be used.
  const variables = { F1_PORT: "0", F1_DATA_FOLDER: `${folder}/data`, F1_BACKUP_FOLDER: `${folder}/backups`, F1_IN_CONTAINER: "" };
  for (const [name, value] of Object.entries(variables)) {
    const before = process.env[name];
    endings.push(() => (before === undefined ? delete process.env[name] : (process.env[name] = before)));
    process.env[name] = value;
  }
  await Bun.write(`${folder}/app.ts`, `export default { name: "made-up", title: "Made-up", shortTitle: "M", hasPage: false, administratorCodeCommand: "bun run made-up-code" };`);
  const log = openLogFile(`${folder}/f1.jsonl`);
  const main = Bun.fileURLToPath(import.meta.resolve("../src/main.ts"));
  let isRunning = true;
  for (let start = 1; start <= 2; start++) {
    const running = keepRunning(main, [`${folder}/app.ts`, "--development"], log);
    const commands = () => shown(log.latest()).filter((line) => line.includes("bun run made-up-code"));
    isRunning = true;
    void running.ended.then(() => (isRunning = false));
    endings.push(running.stop);
    await until(() => commands().length === start || !isRunning);
    expect(commands()).toHaveLength(start);
    running.stop();
    expect(await running.ended).toBe(0);
  }
  const all = shown(log.latest());
  expect(all[0]).toBe("f1/app --------------");
  expect(all.filter((line) => line === "f1/app --------------")).toHaveLength(2);
  expect(all[all.lastIndexOf("f1/app --------------") - 1]).toContain("has stopped");
});

test("f1/app sends the latest lines to each receiver, and then the new ones, also those of a plugin", async () => {
  await Bun.write(`${folder}/plugin.ts`, `console.log("the plugin is here"); console.error("and has a problem"); setInterval(() => {}, 1000);`);
  const lines: LogLine[] = [{ ts: 1, source: "f1/app", isError: false, text: "before" }];
  const listeners = new Set<(lines: readonly LogLine[]) => void>();
  const add = (line: Omit<LogLine, "ts">) => {
    lines.push({ ts: 2, ...line });
    listeners.forEach((listener) => listener(lines.slice(-1)));
  };
  const server = await startServer({
    port: 0,
    dataFolder: folder,
    plugins: [{ name: "lamp", title: "Lamp", serverFile: `${folder}/plugin.ts` }],
    supervisor: { write: add, log: { latest: () => [...lines], onLines: (listener) => (listeners.add(listener), () => void listeners.delete(listener)) } },
  });
  endings.push(server.stop);
  const client = await connectApproved(server.address, folder);
  endings.push(client.close);
  const receive = async (from: Client) => {
    const pieces: LogLine[][] = [];
    const stream = await from.receiveStream("f1/app:outputs.log");
    stream.onPiece(({ data }) => pieces.push(JSON.parse(new TextDecoder().decode(data))));
    return { stream, pieces };
  };
  const first = await receive(client);
  await until(() => shown(first.pieces.flat()).includes("plugin/lamp the plugin is here") && shown(first.pieces.flat()).includes("plugin/lamp ! and has a problem"));
  expect(first.pieces.flat()[0]!.text).toBe("before");
  // Another one gets all of it too.
  const second = await receive(client);
  await until(() => second.pieces.length > 0);
  expect(second.pieces[0]!.length).toBe(3);
  add({ source: "f1/update", isError: false, text: "new" });
  for (const { pieces } of [first, second]) await until(() => pieces.at(-1)!.at(-1)!.text === "new");
  expect(listeners.size).toBe(2);
  first.stream.close();
  await until(() => listeners.size === 1);
});

test("without a supervisor there is no log, and f1/app says so by not having it", async () => {
  const server = await startServer({ port: 0, dataFolder: folder, plugins: [] });
  endings.push(server.stop);
  const client = await connectApproved(server.address, folder);
  endings.push(client.close);
  expect(Object.keys(((await client.get("f1/app")) as unknown as { outputs: object }).outputs)).not.toContain("log");
  expect(await client.receiveStream("f1/app:outputs.log").then(() => "received", ({ code }) => code)).toBe("offline");
});

test("what the packages of a new version say is written in the log", async () => {
  await Bun.write(`${folder}/package.json`, `{ "name": "made-up", "dependencies": { "nowhere": "file:./nowhere" } }`);
  const written: Omit<LogLine, "ts">[] = [];
  await expect(installPackages(folder, (line) => written.push(line))).rejects.toThrow("The packages could not be installed");
  expect(written.length).toBeGreaterThan(0);
  expect(written.every(({ source }) => source === "f1/update")).toBe(true);
});

test("the files with settings that Bun has read are not an error in the log, and what went wrong still is", async () => {
  await Bun.write(`${folder}/.env`, "MADE_UP=1");
  await Bun.write(`${folder}/.env.local`, "MADE_UP=2");
  await Bun.write(`${folder}/package.json`, `{ "name": "made-up", "dependencies": { "nowhere": "file:./nowhere" } }`);
  const written: Omit<LogLine, "ts">[] = [];
  const problem: Error = await installPackages(folder, (line) => written.push(line)).then(() => new Error("It was installed"), (error) => error);
  expect(written.filter(({ text }) => text.includes(".env"))).toEqual([]);
  expect(problem.message).not.toContain(".env");
  expect(problem.message).toContain("nowhere");
  expect(written.some(({ isError, text }) => isError && text.includes("nowhere"))).toBe(true);
});
