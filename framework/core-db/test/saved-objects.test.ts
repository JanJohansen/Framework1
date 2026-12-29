import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { queryId } from "@f1/protocol";
import { createCoreDb } from "../src/index.ts";

test("after a restart, the objects come in the order in which they first came, also when one has been saved again", async () => {
  const folder = await mkdtemp(join(tmpdir(), "f1-saved-objects-"));
  const file = join(folder, "saved.db");
  try {
    const before = createCoreDb({ file });
    for (const name of ["zebra", "ape", "lion"]) await before.set({ id: `f1/${name}`, data: { type: ["animal@1"], persist: true }, from: "f1" });
    await before.patch({ id: "f1/zebra", data: { name: "Zebra" }, from: "f1" });
    await before.close();
    const after = createCoreDb({ file });
    expect(Object.keys((await after.get(queryId({ type: "animal@1" }))) as object)).toEqual(["f1/zebra", "f1/ape", "f1/lion"]);
    await after.close();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
