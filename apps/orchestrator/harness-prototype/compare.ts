/**
 * Gives the practice task to models in turn, each in a new folder, and tells how they did. Nobody is asked: only the commands below are run, and every
 * question is answered with no. Use: bun compare.ts <model> [<model> ...]
 */
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Harness } from "./harness.ts";
import { makePractice, practiceTask } from "./practice.ts";

const allowed = ["bun run test", "bun test", "bun src/main.ts notes.txt", "bun src/main.ts notes.txt --longest"];
const longest = 240_000;
for (const model of process.argv.slice(2)) {
  const folder = join(realpathSync.native(mkdtempSync(join(tmpdir(), "compare-"))), "word-counter");
  makePractice(folder);
  const harness = new Harness(folder, model, [model]);
  harness.facts.mode = "Accept edits";
  harness.facts.allowed = allowed;
  harness.onEntry = (entry) => { if (entry.question && !entry.end) queueMicrotask(() => harness.answer(entry.id, "no", "Only the tests and the program itself can be run now.")); };
  // The model is loaded before the time is taken.
  await new Promise<void>((free) => {
    harness.onFacts = () => { if (harness.facts.status === "Free") free(); };
    harness.send("Answer only with: ready");
  });
  const problem = harness.entries.find(({ request }) => request?.error);
  if (problem) { console.log(`${model} could not be tried: ${problem.request!.error}`); continue; }
  if (Bun.spawnSync(["bun", "test"], { cwd: folder }).exitCode === 0) throw new Error("No test fails before the task, so it shows nothing.");
  harness.newSession();
  const began = Date.now();
  const ended = await new Promise<string>((free) => {
    const timer = setTimeout(() => { harness.interrupt(); free("ran out of time"); }, longest);
    harness.onFacts = () => { if (harness.facts.status === "Free") { clearTimeout(timer); free("finished"); } };
    harness.send(practiceTask);
  });
  const seconds = (Date.now() - began) / 1000;
  const run = (...command: string[]) => { const { exitCode, stdout } = Bun.spawnSync(command, { cwd: folder, timeout: 20_000 }); return { exitCode, text: stdout.toString().trim() }; };
  const tests = run("bun", "test").exitCode === 0;
  const count = run("bun", "src/main.ts", "notes.txt").text;
  const word = run("bun", "src/main.ts", "notes.txt", "--longest").text;
  // Not in the task by name, but said by it: a full stop is left out, the first of equals, and a text without words.
  writeFileSync(join(folder, "other.txt"), "  a bee.\n\tcat dog! \n");
  writeFileSync(join(folder, "empty.txt"), "");
  const other = [run("bun", "src/main.ts", "other.txt").text, run("bun", "src/main.ts", "other.txt", "--longest").text, run("bun", "src/main.ts", "empty.txt").text];
  const of = (type: string) => harness.entries.filter((entry) => entry.type === type);
  console.log(JSON.stringify({ model, ended, seconds, tests, count: count === "9 words", word: word === "quick", other: other[0] === "4 words" && other[1] === "bee", empty: other[2] === "0 words", requests: of("request").length, tools: of("tool").length, failedTools: of("tool").filter(({ tool }) => tool!.failed).map(({ title, tool }) => `${title.slice(0, 90)} => ${tool!.result!.slice(0, 160)}`), refused: of("question").length, tokensOut: of("request").reduce((sum, { request }) => sum + (request!.tokensOut ?? 0), 0), notes: harness.entries.filter(({ from }) => from === "harness").map(({ text }) => text), says: harness.entries.findLast(({ from }) => from === "agent")?.text?.slice(0, 500), folder }, null, 1));
}
process.exit(0);
