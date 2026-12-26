/** The program that F1 starts to keep the saved views. The history itself is in the core, and does not need it. */
import { connect } from "@f1/sdk";
import { startSavedViews } from "./saved-views.ts";

function endWith(reason: string): never {
  console.error(`History plugin: ${reason}`);
  process.exit(1);
}

const f1 = await connect().catch((error: Error) => endWith(error.message));
// A lost connection comes back by itself. This one does not, and the objects belong to somebody else.
f1.onError((error, { about, address }) => {
  if (f1.connection === "closed") endWith(error.message);
  console.error(`History plugin: ${about} ${address}: ${error.message}`);
});
await startSavedViews(f1);
