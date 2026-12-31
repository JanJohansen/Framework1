/** The program that F1 starts. It ends only when F1 does not want it any longer, and says why. */
import { connect } from "@f1/sdk";
import { createRuntime, removeReplacedModels, stopInstalling } from "./environments.ts";
import { usualClock } from "./speaking.ts";
import { startSpeech } from "./speech.ts";

const f1 = await connect();
const folder = process.env.F1_FILES_FOLDER;
if (!folder) throw new Error("F1 has given the plugin no folder for its files");
let stop = async () => {};
async function end(code: number): Promise<never> {
  stopInstalling();
  await stop();
  process.exit(code);
}
f1.onError((error, { about, address }) => {
  console.error(`${f1.name}: ${about} ${address}: ${error.message}`);
  // A lost connection comes back by itself. This one does not.
  if (f1.connection === "closed") void end(1);
});
process.on("SIGTERM", () => void end(0));
// Not worth stopping for, such as when a file is in use.
await removeReplacedModels(folder).catch(console.error);
({ stop } = await startSpeech({ f1, folder, runtime: createRuntime(folder), clock: usualClock, retryTimes: [1000, 2000, 5000, 15_000, 60_000] }));
