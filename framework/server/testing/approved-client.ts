import { createAdministratorCode } from "@f1/core";
import { connect, type Client } from "@f1/sdk";
import { openCoreDb } from "../src/data-folder.ts";

/** Connects a client to a server that a test has started, and makes it an administrator if it is new. */
export async function connectApproved(address: string, dataFolder: string, name = "browser-1"): Promise<Client> {
  const coreDb = openCoreDb(dataFolder);
  const code = await createAdministratorCode(coreDb);
  await coreDb.close();
  return connect({ url: address.replace("http", "ws"), name, secret: "made-up", onWaiting: (_, enter) => void enter(code) });
}
