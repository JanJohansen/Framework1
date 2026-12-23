// PROTOTYPE. bun sqlite.ts
import { Database } from "bun:sqlite";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { openHistory, saveHistory } from "./history";
import { makeObject } from "./data";

const folder = `${import.meta.dir}/dist/sqlite-scratch`;
rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });

function summary(times: number[]) {
  const sorted = times.toSorted((a, b) => a - b);
  const at = (part: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))]!.toFixed(2);
  return `median ${at(0.5)} ms, 99% ${at(0.99)} ms, max ${at(1)} ms`;
}
function time<T>(work: () => T): [number, T] { const start = performance.now(); const result = work(); return [performance.now() - start, result]; }

// 1. Objects
const objects = new Database(`${folder}/objects.sqlite`, { create: true });
objects.exec("PRAGMA journal_mode = WAL; CREATE TABLE object (id TEXT PRIMARY KEY, record TEXT)");
const save = objects.prepare("INSERT INTO object VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET record = excluded.record");
const records = Array.from({ length: 100_000 }, (_, index) => makeObject(index, 100_000));
const [first] = time(() => objects.transaction(() => { for (const record of records) save.run(record.id, JSON.stringify(record)); })());
console.log(`save 100,000 objects at once: ${first.toFixed(0)} ms`);
const [read] = time(() => { for (const row of objects.query("SELECT record FROM object").all() as { record: string }[]) JSON.parse(row.record); });
console.log(`read them again at start: ${read.toFixed(0)} ms`);
const batches = Array.from({ length: 50 }, (_, round) => time(() => objects.transaction(() => { for (let index = 0; index < 1000; index++) { const record = records[(round * 7919 + index * 97) % 100_000]!; save.run(record.id, JSON.stringify({ ...record, round })); } })())[0]);
console.log(`save 1,000 changed objects as one batch: ${summary(batches)}`);
objects.exec("PRAGMA synchronous = FULL");
console.log("synchronous setting (2 is FULL):", objects.query("PRAGMA synchronous").get());
console.log(`save one user setting, safe against power loss: ${summary(Array.from({ length: 400 }, (_, index) => time(() => save.run(records[index]!.id, JSON.stringify({ ...records[index], setting: index })))[0]))}`);

// 2. History: 10,000 entries per second on 1,000 ports, on top of 5 million earlier entries
const file = `${folder}/history.sqlite`;
const history = openHistory(file);
const ports = 1000; let number = 0; const base = 1_700_000_000_000;
function makeEntries(count: number) {
  const entries = new Float64Array(count * 4);
  for (let index = 0; index < count; index++, number++) entries.set([number % ports, Math.floor(number / ports), base + number / 10, 20 + (number % 97) / 10], index * 4);
  return entries;
}
const earlier = 5_000_000;
const [filled] = time(() => {
  history.database.exec("BEGIN");
  // Filled port by port, as this is only preparation.
  for (let port = 0; port < ports; port++) for (let entry = 0; entry < earlier / ports; entry++) history.insert.run(port, entry, base + (entry * ports + port) / 10, 20 + (entry % 97) / 10);
  history.database.exec("COMMIT"); history.database.exec("PRAGMA wal_checkpoint(TRUNCATE)");
});
number = earlier;
console.log(`\nhistory with 5 million earlier entries: ${(statSync(file).size / earlier).toFixed(0)} bytes per entry, filled in ${(filled / 1000).toFixed(1)} s`);

// Runs for some seconds and reports how long the server's thread was unable to do anything else.
async function measure(name: string, everyMilliseconds: number, seconds: number, write: (entries: Float64Array) => void) {
  let longest = 0; const blocked: number[] = [];
  const start = performance.now(); let next = start + everyMilliseconds; let last = start;
  while (performance.now() - start < seconds * 1000) {
    if (performance.now() >= next) { const entries = makeEntries(10 * everyMilliseconds); blocked.push(time(() => write(entries))[0]); next += everyMilliseconds; }
    await new Promise((resolve) => setImmediate(resolve));
    const now = performance.now(); longest = Math.max(longest, now - last); last = now;
  }
  console.log(`${name}: blocked per batch ${summary(blocked)}; longest pause ${longest.toFixed(1)} ms`);
}
await measure("no saving, for comparison", 1000, 4, () => {});
await measure("same thread, once per second", 1000, 8, (entries) => saveHistory(history, entries));
await measure("same thread, every 50 ms", 50, 8, (entries) => saveHistory(history, entries));
const worker = new Worker(`${import.meta.dir}/history-worker.ts`, { env: { ...process.env, HISTORY_FILE: file } });
const workerTimes: number[] = []; let waiting = 0;
await new Promise<void>((resolve) => { worker.onmessage = () => resolve(); });
worker.onmessage = (event) => { waiting--; workerTimes.push(event.data); };
await measure("own thread, once per second", 1000, 8, (entries) => { waiting++; worker.postMessage(entries, [entries.buffer]); });
while (waiting > 0) await Bun.sleep(5);
console.log(`  time used on the other thread: ${summary(workerTimes)}`);

// 3. Asking for history
const latest = history.database.prepare("SELECT number, time, value FROM entry WHERE port = ? ORDER BY number DESC LIMIT 100");
console.log(`latest 100 entries of a port: ${summary(Array.from({ length: 500 }, (_, index) => time(() => latest.all(index * 2))[0]))}`);
const whole = history.database.prepare("SELECT number, time, value FROM entry WHERE port = ?");
let rows = 0;
console.log(`all entries of a port: ${summary(Array.from({ length: 100 }, (_, index) => time(() => { rows = whole.all(index).length; })[0]))}, ${rows} entries`);
const saved = (history.database.query("SELECT count(*) AS total FROM entry").get() as { total: number }).total;
console.log(`entries saved: ${saved === number ? "all" : `${saved} of ${number}`}`);
worker.terminate(); history.database.close(); objects.close();
