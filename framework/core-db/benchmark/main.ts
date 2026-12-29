import { cpus, release, totalmem, version } from "node:os";
import { measureCoreDb, targetAmounts } from "./measure.ts";
import { largeHistory, measureHistory } from "./measure-history.ts";
import { writeResult } from "./result.ts";

// Measures the Core DB, and puts the result first in `results.md`. Started with `bun run benchmark`.

const resultsFile = Bun.file(new URL("results.md", import.meta.url));
const { stdout } = Bun.spawnSync(["git", "status", "--porcelain", "--", ".", ":!*results.md"], { cwd: `${import.meta.dir}/../../..` });
const commit = Bun.spawnSync(["git", "rev-parse", "--short", "HEAD"], { cwd: import.meta.dir }).stdout.toString().trim();

console.log("Measuring the Core DB. Close other programs that use the processor, and wait about a minute.\n");
// One after the other, so that they do not slow each other down.
const measurements = [...(await measureCoreDb(targetAmounts)), ...(await measureHistory(largeHistory))];
const result = writeResult({
  date: new Date().toLocaleDateString("sv"),
  commit: stdout.length > 0 ? `${commit} with changes that are not committed` : commit,
  computer: {
    processor: cpus()[0]!.model.trim(),
    memory: `${Math.round(totalmem() / 2 ** 30)} GB`,
    system: `${version()} (${release()}), Bun ${Bun.version}`,
  },
  measurements,
});
console.log(result);

const [introduction, ...earlier] = (await resultsFile.text()).replaceAll("\r\n", "\n").split(/^(?=## )/m);
await resultsFile.write([introduction, `${result}\n`, ...earlier].join(""));
console.log("Saved in framework/core-db/benchmark/results.md");
