/** The program that F1 starts to run the flows. */
import { connect } from "@f1/sdk";
import { startFlowEngine } from "./engine.ts";

const f1 = await connect();
f1.onError((error, { about, address }) => {
  console.error(`Flow plugin: ${about} ${address}: ${error.message}`);
  // A lost connection comes back by itself. This one does not.
  if (f1.connection === "closed") process.exit(1);
});
await startFlowEngine(f1);
