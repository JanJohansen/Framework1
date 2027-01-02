/** The program that F1 starts. It ends only when F1 does not want it any longer, and says why. */
import { connect } from "@f1/sdk";
import { startModelProviders } from "./model-providers.ts";

function endWith(reason: string): never {
  console.error(`Model providers: ${reason}`);
  process.exit(1);
}

const f1 = await connect().catch((error: Error) => endWith(error.message));
// A lost connection comes back by itself. This one does not, and the objects belong to somebody else.
f1.onError((error, { about, address }) => {
  if (f1.connection === "closed") endWith(error.message);
  console.error(`Model providers: ${about} ${address}: ${error.message}`);
});
await startModelProviders(f1, { lookEvery: 60_000, retryTimes: [1000, 2000, 4000, 8000, 15_000, 30_000, 60_000] });
