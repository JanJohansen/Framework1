/** A client that announces an object and then hangs, in a process of its own. The argument is the address of the hub. */
import { connect } from "@f1/sdk";

const f1 = await connect({ url: process.argv[2]!, name: "hanging" });
f1.announce("object", { type: ["object@1"] });
await f1.get("hanging/object");
console.log("Hanging");
while (true);
