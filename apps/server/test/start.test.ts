import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { keepRunning, restartCode } from "../src/keep-running.ts";

/** Runs a made-up F1 that writes down each start, and ends with the given codes, one after the other. */
async function runWith(program: string): Promise<{ code: number; starts: string[] }> {
  const folder = await mkdtemp(`${tmpdir()}/f1-start-`);
  try {
    await Bun.write(`${folder}/f1.ts`, `import { appendFileSync, readFileSync } from "node:fs";
      appendFileSync(${JSON.stringify(`${folder}/starts.txt`)}, process.argv.slice(2).join(" ") + "\\n");
      const count = readFileSync(${JSON.stringify(`${folder}/starts.txt`)}, "utf8").trim().split("\\n").length;
      ${program}`);
    const code = await keepRunning(`${folder}/f1.ts`, ["--development"]).ended;
    return { code, starts: (await Bun.file(`${folder}/starts.txt`).text()).trim().split("\n") };
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
}

test("F1 is started again with the same arguments when it asks for it, and not otherwise", async () => {
  expect(await runWith(`process.exit(count < 3 ? ${restartCode} : 0);`)).toEqual({ code: 0, starts: ["--development", "--development", "--development"] });
  expect(await runWith("process.exit(1);")).toEqual({ code: 1, starts: ["--development"] });
});

test("F1 is asked to stop, so that it can save first", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-start-`);
  await Bun.write(`${folder}/f1.ts`, `process.on("message", async (message) => { if (message === "stop") { await Bun.write(${JSON.stringify(`${folder}/saved.txt`)}, "saved"); process.exit(0); } });
    await Bun.write(${JSON.stringify(`${folder}/runs.txt`)}, "");
    setInterval(() => {}, 1000);`);
  const running = keepRunning(`${folder}/f1.ts`, []);
  while (!(await Bun.file(`${folder}/runs.txt`).exists())) await Bun.sleep(5);
  running.stop();
  expect(await running.ended).toBe(0);
  expect(await Bun.file(`${folder}/saved.txt`).text()).toBe("saved");
  await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
});
