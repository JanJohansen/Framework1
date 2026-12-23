/** The program that F1 starts. It ends when there is nothing more it can do, and says why. */
import { connect } from "@f1/sdk";
import { startPluginServer } from "./plugin-server.ts";
import { readSettings } from "./settings.ts";

function endWith(reason: string): never {
  console.error(`Home Assistant plugin: ${reason}`);
  process.exit(1);
}

try {
  const settings = readSettings(process.env);
  const f1 = await connect();
  // A lost connection comes back by itself. This one does not, and the objects belong to somebody else.
  f1.onError((error, { about, address }) => {
    if (f1.connection === "closed") endWith(error.message);
    console.error(`Home Assistant plugin: ${about} ${address}: ${error.message}`);
  });
  await startPluginServer({ f1, ...settings, onEnd: endWith });
} catch (error) {
  endWith(error instanceof Error ? error.message : String(error));
}
