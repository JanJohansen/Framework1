/** The program that F1 starts to keep the dashboards. What is on them belongs to others, and does not need it. */
import { connect } from "@f1/sdk";
import { startBoards } from "./boards.ts";
import { startForAgents } from "./for-agents.ts";

function endWith(reason: string): never {
  console.error(`Dashboard plugin: ${reason}`);
  process.exit(1);
}

const f1 = await connect().catch((error: Error) => endWith(error.message));
// A lost connection comes back by itself. This one does not, and the objects belong to somebody else.
f1.onError((error, { about, address }) => {
  if (f1.connection === "closed") endWith(error.message);
  console.error(`Dashboard plugin: ${about} ${address}: ${error.message}`);
});
startForAgents(f1, await startBoards(f1));
