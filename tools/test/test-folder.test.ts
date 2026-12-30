import { expect, test } from "bun:test";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { testFiles } from "../test-folder.ts";

const module = JSON.stringify(`${import.meta.dir.replaceAll("\\", "/")}/../test-folder.ts`);

/** Runs a program that uses the folder and starts another, and returns the folder for temporary files that each of them sees. */
async function run(ending = ""): Promise<{ outer: string; inner: string; isThere: boolean }> {
  const inner = `import { tmpdir } from "node:os"; import { useTestFolder } from ${module}; useTestFolder(); console.log(tmpdir());`;
  const program = `
    import { existsSync } from "node:fs";
    import { tmpdir } from "node:os";
    import { useTestFolder } from ${module};
    useTestFolder();
    const inner = Bun.spawnSync([process.execPath, "-e", ${JSON.stringify(inner)}], { env: process.env, stderr: "inherit" }).stdout.toString().trim();
    await Bun.write(tmpdir() + "/left/behind.txt", "x");
    console.log(JSON.stringify({ outer: tmpdir(), inner, isThere: existsSync(tmpdir()) }));
    ${ending}`;
  // As a command that somebody gives, and not as one inside the run that this test belongs to.
  const running = Bun.spawn([process.execPath, "-e", program], { env: { ...process.env, F1_TEST_RUN: "" }, stdout: "pipe", stderr: "pipe" });
  const [output, errors] = await Promise.all([running.stdout.text(), running.stderr.text()]);
  expect(errors).toBe("");
  return JSON.parse(output);
}

test("a command and what it starts share a folder outside of the repo, which is gone afterwards", async () => {
  const { outer, inner, isThere } = await run();
  expect(isThere).toBe(true);
  expect(inner).toBe(outer);
  expect(resolve(outer, "..")).toBe(resolve(testFiles));
  expect(Bun.spawnSync(["git", "rev-parse"], { cwd: testFiles }).exitCode).not.toBe(0);
  expect(existsSync(outer)).toBe(false);
});

test("it is gone too when the command ends early", async () => {
  const { outer } = await run("process.exit(1);");
  expect(existsSync(outer)).toBe(false);
});

test("what a command that was stopped has left is removed by the next one, and what one that still runs has is kept", async () => {
  const ended = Bun.spawn([process.execPath, "-e", ""]);
  await ended.exited;
  const [left, used] = [`${testFiles}/run-${ended.pid}`, `${testFiles}/run-${process.pid}`];
  const isOwn = !existsSync(used);
  for (const folder of [left, used]) mkdirSync(folder, { recursive: true });
  try {
    await run();
    expect(existsSync(left)).toBe(false);
    expect(existsSync(used)).toBe(true);
  } finally {
    if (isOwn) rmSync(used, { recursive: true });
  }
});
