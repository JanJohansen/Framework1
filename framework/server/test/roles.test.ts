import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { notification } from "@f1/sdk";
import { openCoreDb } from "../src/data-folder.ts";
import { startServer } from "../src/server.ts";
import { connectApproved } from "../testing/approved-client.ts";

let dataFolder: string;
beforeEach(async () => void (dataFolder = await mkdtemp(`${tmpdir()}/f1-roles-`)));
afterEach(() => rm(dataFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

/** What administrators are told about roles, each time F1 starts. */
async function toldAtStart() {
  const server = await startServer({ port: 0, plugins: [], dataFolder });
  const administrator = await connectApproved(server.address, dataFolder);
  try {
    const current = administrator.subscribe({ type: notification }, ["outputs"]);
    await current.ready;
    const told = Object.values(current.data).map(({ outputs }) => outputs).filter(({ leadsTo }) => leadsTo?.value === "#/admin");
    return told.map(({ title, text, to }) => ({ title: title?.value, text: text?.value, to: to?.value }));
  } finally {
    administrator.close();
    await server.stop();
  }
}

test("administrators are told once which clients have become guests, when F1 gets roles", async () => {
  // As an F1 from before there were roles has saved it.
  const coreDb = openCoreDb(dataFolder);
  await coreDb.set({ id: "client/tablet", data: { type: ["client@1"], persist: true, name: "Kitchen tablet", outputs: { waiting: { value: false }, administrator: { value: false }, type: { value: "browser" } } }, from: "f1" });
  await coreDb.close();

  const told = [{ title: "Each client has a role now", text: expect.stringContaining("Kitchen tablet") as string, to: ["role:administrator"] }];
  expect(await toldAtStart()).toEqual(told);
  // It stays until somebody closes it, and is not told again.
  expect(await toldAtStart()).toEqual(told);
});

test("nobody is told about roles in a new installation", async () => {
  expect(await toldAtStart()).toEqual([]);
});
