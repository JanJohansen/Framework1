/**
 * An owner in a process of its own, which stops reading when it is told to. The argument is the address of
 * the hub. It writes "paused" and then reads nothing from the hub until it gets a line on its own input. In
 * the end it writes what it has been asked for, and what it has seen of its own object, as JSON.
 */
import { readSync } from "node:fs";
import { connect } from "@f1/sdk";

const f1 = await connect({ url: process.argv[2]!, name: "slow" });
const asked: [input: string, value: unknown][] = [];
const lamp = f1.announce("lamp", {
  type: ["lamp@1"],
  outputs: { text: { value: "" } },
  onInput: { level: (value: unknown) => asked.push(["level", value]), on: (value: unknown) => asked.push(["on", value]) },
});
const own = f1.subscribe("slow/lamp");
f1.subscribe("hue/control:outputs.pause").onEvent(() => {
  setTimeout(() => {
    console.log("paused");
    readSync(0, new Uint8Array(1));
  }, 20);
});
f1.subscribe("hue/control:outputs.finish").onEvent(async () => {
  await f1.get("hue/control");
  console.log(JSON.stringify({ asked, inputs: own.data?.inputs }));
  process.exit(0);
});
await Promise.all([own.ready, f1.get(lamp.id), f1.get("hue/control")]);
console.log("ready");
