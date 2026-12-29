import { expect, test } from "bun:test";
import { cpus } from "node:os";

/** What a program sees that is started after `leaveRoom`, and that then tries to get a higher priority, as Edge does. */
async function startEager(calls: string, threads?: number) {
  const eager = `
    const { constants, getPriority, setPriority } = require("node:os");
    try { setPriority(constants.priority.PRIORITY_ABOVE_NORMAL); } catch {}
    console.log(JSON.stringify({ priority: getPriority() }));`;
  const program = `
    import { leaveRoom } from ${JSON.stringify(`${import.meta.dir.replaceAll("\\", "/")}/../leave-room.ts`)};
    const allowed = ${calls};
    const running = Bun.spawnSync([process.execPath, "-e", ${JSON.stringify(eager)}], { stderr: "inherit" });
    console.log(JSON.stringify({ allowed, ...JSON.parse(running.stdout.toString()) }));`;
  const env = { ...process.env, F1_THREADS: threads === undefined ? "" : String(threads) };
  const running = Bun.spawn([process.execPath, "-e", program], { env, stdout: "pipe", stderr: "pipe" });
  const [output, errors] = await Promise.all([running.stdout.text(), running.stderr.text()]);
  expect(errors).toBe("");
  return JSON.parse(output) as { allowed: number; priority: number };
}

test("a program that is started cannot raise its priority again", async () => {
  const { allowed, priority } = await startEager("leaveRoom()");
  expect(allowed).toBe(Math.max(2, Math.floor(cpus().length / 2)));
  expect(priority).toBeGreaterThan(0);
});

test("the limits hold when they are set again by a program inside, with fewer threads and the lowest priority", async () => {
  const { allowed, priority } = await startEager("(leaveRoom(), leaveRoom({ isLowest: true }))", 2);
  expect(allowed).toBe(2);
  expect(priority).toBeGreaterThanOrEqual(19);
});
