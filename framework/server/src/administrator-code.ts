/**
 * Prints a new administrator code. Whoever can run this has access to the saved data on the computer
 * where F1 runs, and that is what gives them the right to approve the first client.
 */
import { createAdministratorCode } from "@f1/core";
import { openCoreDb, usualDataFolder } from "./data-folder.ts";

const coreDb = openCoreDb(usualDataFolder);
const code = await createAdministratorCode(coreDb);
await coreDb.close();
console.log(`Administrator code: ${code}\nEnter it on the page that waits for approval. It works once, and expires after 10 minutes.`);
