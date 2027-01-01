/** The plugin server with made-up models, for tests with a browser, which F1 starts instead of the real one. OmniVoice and Parakeet v2 are not installed. */
import { connect } from "@f1/sdk";
import { usualClock } from "../src/plugin-server/speaking.ts";
import { startSpeech } from "../src/plugin-server/speech.ts";
import { createMadeUpRuntime } from "./made-up-runtime.ts";

const f1 = await connect();
const speech = await startSpeech({ f1, folder: process.env.F1_FILES_FOLDER!, runtime: createMadeUpRuntime(["parakeet-v3", "voxcpm", "pocket-tts-int8", "dpdfnet"], process.env.F1_FILES_FOLDER!), clock: usualClock, retryTimes: [1000] });
f1.onError(() => {
  if (f1.connection === "closed") void speech.stop().then(() => process.exit(1));
});
process.on("SIGTERM", () => void speech.stop().then(() => process.exit(0)));
