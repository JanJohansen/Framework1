/** The program that F1 starts. It ends only when F1 does not want it any longer, and says why. */
import { connect } from "@f1/sdk";
import { showPluginProblem, startPluginServer } from "./plugin-server.ts";
import { readSettings, type Settings } from "./settings.ts";

function endWith(reason: string): never {
  console.error(`TeamSpeak plugin: ${reason}`);
  process.exit(1);
}

const f1 = await connect().catch((error: Error) => endWith(error.message));
// A lost connection comes back by itself. This one does not, and the objects belong to somebody else.
f1.onError((error, { about, address }) => {
  if (f1.connection === "closed") endWith(error.message);
  console.error(`TeamSpeak plugin: ${about} ${address}: ${error.message}`);
});
const settings = settingsOrProblem();
if (settings) startPluginServer({ f1, ...settings });

/** The program goes on without them, since F1 would otherwise start it again and again, and it can say what is missing. */
function settingsOrProblem(): Settings | undefined {
  try {
    return readSettings(process.env);
  } catch (error) {
    showPluginProblem(f1, (error as Error).message);
    return undefined;
  }
}
