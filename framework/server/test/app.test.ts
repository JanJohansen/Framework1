import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { appArguments, loadApp } from "../src/app.ts";
import { installPackages } from "../src/updates.ts";

let folder: string;
beforeEach(async () => void (folder = await mkdtemp(`${tmpdir()}/f1-app-`)));
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

test("the first argument of a program is the file of the app", () => {
  expect(appArguments(["apps/zoo.ts", "--template"])).toEqual({ appFile: resolve("apps/zoo.ts"), isDevelopment: false, withTemplate: true });
  expect(() => appArguments(["--development"])).toThrow("Say first which app to run");
  expect(() => appArguments([])).toThrow("Say first which app to run");
});

test("a file that is not that of an app says so", async () => {
  await Bun.write(`${folder}/app.ts`, "export default { plugins: [] };");
  await Bun.write(`${folder}/other.ts`, "export const nothing = 1;");
  expect(await loadApp(`${folder}/app.ts`)).toEqual({ plugins: [] });
  await expect(loadApp(`${folder}/other.ts`)).rejects.toThrow("does not say what the app is");
});

test("a new version whose packages have moved is installed before it is prepared", async () => {
  const write = (path: string, content: object) => Bun.write(`${folder}/${path}`, JSON.stringify(content));
  await write("package.json", { name: "zoo", private: true, workspaces: ["app", "parts/*"] });
  await write("app/package.json", { name: "app", dependencies: { "@zoo/lion": "workspace:*" } });
  await write("parts/lion/package.json", { name: "@zoo/lion", exports: "./index.json" });
  await write("parts/lion/index.json", { roars: true });
  const locking = Bun.spawn([process.execPath, "install", "--lockfile-only"], { cwd: folder, stdout: "ignore", stderr: "ignore" });
  expect(await locking.exited).toBe(0);

  await Bun.write(`${folder}/app/app.ts`, 'import lion from "@zoo/lion";\nconsole.log(lion.roars);');
  const startApp = () => Bun.spawnSync([process.execPath, "app.ts"], { cwd: `${folder}/app` }).stdout.toString().trim();

  expect(startApp()).toBe("");
  // From the folder of the app, as F1 does it.
  await installPackages(`${folder}/app`);
  expect(startApp()).toBe("true");

  await write("package.json", { name: "zoo", private: true, workspaces: ["app"] });
  await expect(installPackages(`${folder}/app`)).rejects.toThrow("The packages could not be installed");
});
