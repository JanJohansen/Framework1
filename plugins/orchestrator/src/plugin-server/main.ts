/** The program that F1 starts. It ends only when F1 does not want it any longer, and says why. */
import { connect } from "@f1/sdk";
import { startOrchestrator } from "./orchestrator.ts";

function endWith(reason: string): never {
  console.error(`Orchestrator: ${reason}`);
  process.exit(1);
}

const filesFolder = process.env.F1_FILES_FOLDER ?? endWith("F1 gave it no folder for its files");
const f1 = await connect().catch((error: Error) => endWith(error.message));
// A lost connection comes back by itself. This one does not, and the objects belong to somebody else.
f1.onError((error, { about, address }) => {
  if (f1.connection === "closed") endWith(error.message);
  console.error(`Orchestrator: ${about} ${address}: ${error.message}`);
});
await startOrchestrator(f1, { filesFolder, url: process.env.F1_ADDRESS! });
