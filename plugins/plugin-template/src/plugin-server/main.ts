/** The program that F1 starts for the plugin. */
import { connect } from "@f1/sdk";
import { startMadeUpObjects } from "./made-up-objects.ts";

const f1 = await connect();
f1.onError((error, { about, address }) => {
  console.error(`${f1.name}: ${about} ${address}: ${error.message}`);
  // A lost connection comes back by itself. This one does not.
  if (f1.connection === "closed") process.exit(1);
});
await startMadeUpObjects(f1);
