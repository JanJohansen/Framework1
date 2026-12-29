/**
 * Prints a new administrator code, for the app that the first argument leads to. Without one, it is for the app in the usual data folder. Whoever can run this has access to the saved data on the computer
 * where F1 runs, and that is what gives them the right to approve the first client.
 */
import { createAdministratorCode } from "@f1/core";
import { appArguments, loadApp } from "./app.ts";
import { dataFolderOf, openCoreDb } from "./data-folder.ts";

const given = process.argv.slice(2);
const coreDb = openCoreDb(dataFolderOf(given.length === 0 ? undefined : await loadApp(appArguments(given).appFile)));
const code = await createAdministratorCode(coreDb);
await coreDb.close();
console.log(`Administrator code: ${code}\nEnter it on the page that waits for approval. It works once, and expires after 10 minutes.`);
