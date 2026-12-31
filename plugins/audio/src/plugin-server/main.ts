/** The program that F1 starts. It ends only when F1 does not want it any longer, and says why. */
import { connect } from "@f1/sdk";
import { startAudio } from "./audio.ts";
import { createFfmpeg } from "./decoder.ts";
import { usualClock } from "./playing.ts";

const f1 = await connect();
const folder = process.env.F1_FILES_FOLDER;
if (!folder) throw new Error("F1 has given the plugin no folder for its files");
let stop = () => {};
function end(code: number): never {
  stop();
  process.exit(code);
}
f1.onError((error, { about, address }) => {
  console.error(`${f1.name}: ${about} ${address}: ${error.message}`);
  // A lost connection comes back by itself. This one does not.
  if (f1.connection === "closed") end(1);
});
process.on("SIGTERM", () => end(0));
({ stop } = await startAudio({ f1, folder, decoder: createFfmpeg(), clock: usualClock, retryTimes: [1000, 2000, 5000, 15_000, 60_000] }));
