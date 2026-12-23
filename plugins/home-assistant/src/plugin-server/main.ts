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
  await startPluginServer({ f1: await connect(), ...settings, onEnd: endWith });
} catch (error) {
  endWith(error instanceof Error ? error.message : String(error));
}
