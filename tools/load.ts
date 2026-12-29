/**
 * Measures what it costs in time to run tests gently, and how much of the processor other programs use meanwhile. It runs the same few tests in two ways:
 * `usual` as `bun run verify` does, with several at the same time, and `gentle` with one at a time at the lowest priority. It takes about a minute.
 *
 * `bun run load "with Brave"` gives the measurement a name, and the table at the end also has the earlier ones, so that two situations can be compared. It is no
 * test: nothing is too slow, and it fails only when one of the tests in it does.
 */
import { appendFile, mkdir } from "node:fs/promises";
import { constants, cpus, setPriority, tmpdir } from "node:os";
import { finishAllApps } from "./apps.ts";
import { leaveRoom } from "./leave-room.ts";

const ways = { usual: { atOnce: 4 }, gentle: { atOnce: 1 } } as const;
type Way = keyof typeof ways;

/** Some of each type: the type check, tests with files and with a hub, and one with a browser. */
const work = [
  ["bunx", "tsc"],
  ["bun", "run", "test", "framework/core-db"],
  ["bun", "run", "test", "apps/home/plugins/mcp"],
  ["bun", "run", "test:browser", "explorer-search"],
];

/** What was seen of the whole computer during a time. */
interface Load {
  seconds: number;
  /** How much of the processor was used, from 0 to 100, by all programs together. */
  processor: number;
  /** In milliseconds. How late a timer was, in the worst of a hundred cases, which is about how long a click can have to wait. */
  delay: number;
}

interface Measurement {
  name: string;
  /** Before the tests, so it is what other programs use. */
  before: Load;
  usual: Load;
  gentle: Load;
}

const root = `${import.meta.dir}/..`;
const folder = `${tmpdir()}/f1-verify`;
const savedFile = `${folder}/load.jsonl`;

const [given, way] = process.argv.slice(2);
if (given === "--run") await runWork(way as Way);
else await measure(given ?? "without a name");

/** In a process of its own, since what it starts gets its limits, and the one that measures must have none. */
async function runWork(way: Way): Promise<never> {
  leaveRoom();
  if (way === "gentle") setPriority(constants.priority.PRIORITY_LOW);
  const waiting = work.values();
  let hasFailed = false;
  await Promise.all(
    Array.from({ length: ways[way].atOnce }, async () => {
      for (const command of waiting) {
        const running = Bun.spawn(command, { cwd: root, stdout: "pipe", stderr: "pipe" });
        const [output, errors, exitCode] = await Promise.all([running.stdout.text(), running.stderr.text(), running.exited]);
        if (exitCode === 0) continue;
        hasFailed = true;
        console.error(`FAILED ${command.join(" ")}\n${output}${errors}`);
      }
    }),
  );
  process.exit(hasFailed ? 1 : 0);
}

async function measure(name: string): Promise<void> {
  await mkdir(folder, { recursive: true });
  // Otherwise the first way would also have to compile the page.
  await finishAllApps();
  const before = await loadDuring(() => Bun.sleep(5000));
  const measured = { name, before, usual: await loadOf("usual"), gentle: await loadOf("gentle") } satisfies Measurement;
  await appendFile(savedFile, `${JSON.stringify(measured)}\n`);
  const all = (await Bun.file(savedFile).text()).trim().split("\n").map((line) => JSON.parse(line) as Measurement);
  const inWords = ({ seconds, processor, delay }: Load) => `${seconds.toFixed(0)} s, ${processor.toFixed(0)} %, ${delay.toFixed(0)} ms`;
  console.table(all.map(({ name, before, usual, gentle }) => ({ Measurement: name, "Other programs": `${before.processor.toFixed(0)} %, ${before.delay.toFixed(0)} ms`, Usual: inWords(usual), Gentle: inWords(gentle), "Gentle takes": `${(gentle.seconds / usual.seconds).toFixed(1)} times as long` })));
  console.log(`The time, how much of the processor all programs used, and how late a timer was in the worst of a hundred cases.\nThe measurements are in ${savedFile}`);
}

function loadOf(way: Way): Promise<Load> {
  return loadDuring(async () => {
    const running = Bun.spawn([process.execPath, import.meta.path, "--run", way], { cwd: root, stdout: "inherit", stderr: "inherit" });
    if ((await running.exited) !== 0) throw new Error(`A test failed, so "${way}" was not measured`);
  });
}

async function loadDuring(work: () => Promise<unknown>): Promise<Load> {
  const delays: number[] = [];
  const timerEvery = 50;
  let expected = performance.now() + timerEvery;
  const timer = setInterval(() => {
    const now = performance.now();
    delays.push(Math.max(0, now - expected));
    expected = now + timerEvery;
  }, timerEvery);
  const [before, startedAt] = [processorTimes(), performance.now()];
  try {
    await work();
  } finally {
    clearInterval(timer);
  }
  const after = processorTimes();
  const seconds = (performance.now() - startedAt) / 1000;
  return { seconds, processor: (100 * (after.busy - before.busy)) / (after.all - before.all), delay: delays.sort((first, second) => first - second)[Math.floor(delays.length * 0.99)] ?? 0 };
}

/** Of all threads of the processor together, since the computer was started. */
function processorTimes(): { busy: number; all: number } {
  const times = cpus().map(({ times }) => times);
  const all = times.reduce((sum, { user, nice, sys, idle, irq }) => sum + user + nice + sys + idle + irq, 0);
  return { all, busy: all - times.reduce((sum, { idle }) => sum + idle, 0) };
}
