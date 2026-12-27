/** The program that F1 starts, where AI agents connect. It ends only when F1 does not want it any longer, and says why. */
import { connect } from "@f1/sdk";
import { startAgents } from "./agents.ts";

function endWith(reason: string): never {
  console.error(`Agents plugin: ${reason}`);
  process.exit(1);
}

const f1 = await connect().catch((error: Error) => endWith(error.message));
// A lost connection comes back by itself. This one does not, and the objects belong to somebody else.
f1.onError((error, { about, address }) => {
  if (f1.connection === "closed") endWith(error.message);
  console.error(`Agents plugin: ${about} ${address}: ${error.message}`);
});
/** The names that F1 itself accepts, which it gives to its plugins with the rest of the environment. */
const names = (process.env.F1_NAMES ?? "").split(",").map((name) => name.trim()).filter(Boolean);
await startAgents({ f1, url: process.env.F1_ADDRESS!, names, hasProxy: Boolean(process.env.F1_PROXY) });
