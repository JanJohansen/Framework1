// PROTOTYPE. bun indexes.ts
import { Store, matches, type Design, type Query } from "./store";
import { makeObject, mixedQuery, random, resetRandom, sameStateQuery } from "./data";

function summary(times: number[]) {
  times.sort((a, b) => a - b);
  const at = (part: number) => times[Math.min(times.length - 1, Math.floor(times.length * part))]!.toFixed(4);
  return `median ${at(0.5)} ms, 99% ${at(0.99)} ms, max ${at(1)} ms`;
}

function run(design: Design, total: number, workload: "mixed" | "same state") {
  resetRandom();
  const store = new Store(design);
  Bun.gc(true);
  const memoryBefore = process.memoryUsage().rss;
  let start = performance.now();
  for (let index = 0; index < total; index++) store.put(makeObject(index, total));
  const loading = performance.now() - start;
  Bun.gc(true);
  const memory = (process.memoryUsage().rss - memoryBefore) / 1e6;

  let notifications = 0;
  const openTimes: number[] = []; const sizes: number[] = [];
  const queries: Query[] = Array.from({ length: 1000 }, () => (workload === "mixed" ? mixedQuery(total) : sameStateQuery(total)));
  for (const query of queries) {
    start = performance.now();
    const open = store.open(query, () => notifications++);
    openTimes.push(performance.now() - start);
    sizes.push(open.matches.size);
  }
  const ids = [...store.entries.keys()];
  const modes = ["idle", "running", "failed", "waiting"];
  const change = (index: number) => {
    const id = ids[random(ids.length)]!; const object = store.entries.get(id)!.object;
    if (workload === "same state" || index % 2) store.setState(id, "on", !object.states.on);
    else store.setState(id, "mode", modes[random(4)]!);
  };
  for (let index = 0; index < 2000; index++) change(index);
  store.queriesChecked = 0; notifications = 0;
  const changeTimes: number[] = [];
  const count = design === "every query" ? 10_000 : 100_000;
  const all = performance.now();
  for (let index = 0; index < count; index++) { start = performance.now(); change(index); changeTimes.push(performance.now() - start); }
  const elapsed = performance.now() - all;
  const checked = store.queriesChecked / count; const notified = notifications / count;

  start = performance.now();
  const owned = ids.filter((id) => id.startsWith("plugin-3/"));
  for (const id of owned) store.setOnline(id, false);
  const offline = performance.now() - start;

  let wrong = 0;
  for (const open of store.openQueries) {
    let expected = 0;
    for (const { tokens, object } of store.entries.values()) if (matches(open.query, tokens)) { expected++; if (!open.matches.has(object.id)) wrong++; }
    if (expected !== open.matches.size) wrong++;
  }
  console.log(`\n${design} | ${total} objects | ${workload}`);
  console.log(`  load all: ${loading.toFixed(0)} ms, memory ${memory.toFixed(0)} MB`);
  console.log(`  open a query: ${summary(openTimes)}, largest result ${Math.max(...sizes)}`);
  console.log(`  one change:   ${summary(changeTimes)}, ${Math.round((count / elapsed) * 1000).toLocaleString("en")} per second, ${checked.toFixed(1)} queries checked, ${notified.toFixed(2)} notified`);
  console.log(`  ${owned.length} objects go offline: ${offline.toFixed(1)} ms`);
  console.log(`  compared with checking everything: ${wrong === 0 ? "correct" : `${wrong} WRONG`}`);

  if (design === "by rarest condition" && workload === "mixed") {
    for (const query of [[["type:lamp"]], [["type:lamp"], ["state:on=true"]]] as Query[]) {
      const times: number[] = []; let size = 0;
      for (let index = 0; index < 50; index++) { start = performance.now(); size = store.find(query).size; times.push(performance.now() - start); }
      console.log(`  large query ${JSON.stringify(query)}: ${size} matches, ${summary(times)}`);
    }
  }
}

// Optional argument: the number of objects. Each design gets its own process with `bun indexes.ts <objects> "<design>"`, so that memory is measured correctly.
const [onlyTotal, onlyDesign] = process.argv.slice(2);
for (const total of onlyTotal ? [Number(onlyTotal)] : [1000, 100_000])
  for (const workload of ["mixed", "same state"] as const)
    for (const design of ["every query", "by changed token", "by rarest condition"] as const) if (!onlyDesign || onlyDesign === design) run(design, total, workload);
