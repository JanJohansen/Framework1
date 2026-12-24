/** The program that F1 starts when the demo is wanted. */
import { connect } from "@f1/sdk";
import { startDemo } from "./demo.ts";

const f1 = await connect();
f1.onError((error, { about, address }) => {
  console.error(`Demo plugin: ${about} ${address}: ${error.message}`);
  // A lost connection comes back by itself. This one does not.
  if (f1.connection === "closed") process.exit(1);
});
await startDemo(f1);
