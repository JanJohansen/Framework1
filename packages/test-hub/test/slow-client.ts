/**
 * A client in a process of its own, which stops reading when it is told to. The argument is the address of
 * the hub. It writes "paused" and then reads nothing from the hub until it gets a line on its own input. In
 * the end it writes what it has received as JSON.
 */
import { readSync } from "node:fs";
import { connect } from "@f1/sdk";

const f1 = await connect({ url: process.argv[2]!, name: "slow" });
const received = { events: [] as number[], lost: [] as { after: number; count: number }[], changes: 0, replies: 0 };

const lamp = f1.subscribe("hue/lamp:outputs.level.value");
lamp.onChange(() => received.changes++);
const whole = f1.subscribe("hue/changing");
const query = f1.subscribe({ owner: "hue" }, ["outputs.level"]);
const log = f1.subscribe("hue/lamp:outputs.log");
log.onEvent(({ data }) => received.events.push((data as { number: number }).number));
log.onLost((count) => received.lost.push({ after: received.events.length, count }));

f1.subscribe("hue/control:outputs.pause").onEvent(({ data }) => {
  // The answers come while nobody reads them.
  for (let number = 0; number < (data as number); number++) void f1.get("hue/large").then(() => received.replies++);
  setTimeout(() => {
    console.log("paused");
    readSync(0, new Uint8Array(1));
  }, 20);
});
f1.subscribe("hue/control:outputs.finish").onEvent(async () => {
  await f1.get("hue/control");
  console.log(JSON.stringify({ ...received, level: lamp.data, whole: whole.data ?? null, query: query.data }));
  process.exit(0);
});
await Promise.all([lamp.ready, whole.ready, query.ready, log.ready, f1.get("hue/control")]);
console.log("ready");
