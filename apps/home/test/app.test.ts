import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { compilePlugins, pluginsOf } from "@f1/server";
import home1 from "../src/app.ts";

test("the plugin template is there only when it is asked for", () => {
  expect(pluginsOf(home1, { withTemplate: false })).not.toContainEqual(expect.objectContaining({ name: home1.pluginTemplate! }));
  expect(pluginsOf(home1, { withTemplate: true })).toContainEqual(expect.objectContaining({ name: home1.pluginTemplate! }));
});

// The editor of the code of scripts is large, so this takes some seconds on a busy computer.
test("the plugins of the app can be compiled, and contain no Vue of their own", async () => {
  const folder = await mkdtemp(`${tmpdir()}/f1-home-`);
  try {
    const compiled = await compilePlugins(pluginsOf(home1, { withTemplate: true }), { uiFolder: folder });
    expect(compiled.flatMap(({ uiProblem }) => uiProblem ?? [])).toEqual([]);
    const explorer = compiled.find(({ name }) => name === "explorer")!;
    const code = await Bun.file(`${folder}${explorer.ui!.replace("/plugins", "")}`).text();
    expect(new Set(new Bun.Transpiler({ loader: "js" }).scanImports(code).map(({ path }) => path))).toEqual(new Set(["vue"]));
    expect(compiled.find(({ name }) => name === "home-assistant")).not.toHaveProperty("ui");
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  }
});
