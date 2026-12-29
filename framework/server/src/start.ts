/** What `bun start` runs: an app, which is started again when an administrator has asked for a new version on the page. The arguments are those of `main.ts`. */
import { keepRunning } from "./keep-running.ts";

const f1 = keepRunning(`${import.meta.dir}/main.ts`, process.argv.slice(2));
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) process.on(signal, f1.stop);
process.exit(await f1.ended);
