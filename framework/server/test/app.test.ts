import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { appFrom } from "@f1/sdk";
import { appArguments, loadApp, type App } from "../src/app.ts";
import { appFilesOf } from "../src/app-files.ts";
import { finishFiles } from "../src/finished-files.ts";
import { startServer } from "../src/server.ts";
import { installPackages } from "../src/updates.ts";
import { connectApproved } from "../testing/approved-client.ts";
import { writePlugin } from "../testing/made-up-plugin.ts";

let folder: string;
beforeEach(async () => void (folder = await mkdtemp(`${tmpdir()}/f1-app-`)));
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));

test("the first argument of a program is the file of the app", () => {
  expect(appArguments(["apps/zoo.ts", "--template"])).toEqual({ appFile: resolve("apps/zoo.ts"), isDevelopment: false, withTemplate: true });
  expect(() => appArguments(["--development"])).toThrow("Say first which app to run");
  expect(() => appArguments([])).toThrow("Say first which app to run");
});

test("a file that is not that of an app says so", async () => {
  await Bun.write(`${folder}/app.ts`, "export default { name: 'zoo' };");
  await Bun.write(`${folder}/other.ts`, "export const nothing = 1;");
  expect(await loadApp(`${folder}/app.ts`)).toHaveProperty("name", "zoo");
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

const zoo = { name: "zoo", title: 'Lions & "Co" $& more', shortTitle: "Zoo", groupBy: "animal" };

test("the page has the names and the icon of the app before it is connected, and so has a phone that installs it", async () => {
  await Bun.write(`${folder}/page/index.html`, '<html><head><title>Framework1</title></head><body><div id="app"><p>…</p></div></body></html>');
  for (const name of ["icon.svg", "icon-192.png", "icon-512.png", "icon-to-cut-192.png", "icon-to-cut-512.png"]) await Bun.write(`${folder}/icons/${name}`, `The picture ${name}`);
  const server = await startServer({ app: { ...zoo, iconFolder: `${folder}/icons` }, port: 0, plugins: [], dataFolder: `${folder}/data`, pageFolder: `${folder}/page` });
  try {
    const get = async (path: string) => fetch(server.address + path);
    const page = await (await get("/")).text();
    expect(page).toContain("<title>Lions &amp; &quot;Co&quot; $&amp; more</title>");
    expect(page).toContain('<meta name="apple-mobile-web-app-title" content="Zoo" />');
    expect(page).toContain("<p>Connecting to Lions &amp; &quot;Co&quot; $&amp; more …</p></div>");
    expect(page).toContain('<link rel="icon" href="/icon.svg"');
    const manifest = (await (await get("/app.webmanifest")).json()) as { icons: { src: string; type: string }[] };
    expect(manifest).toMatchObject({ name: zoo.title, short_name: "Zoo", display: "standalone" });
    for (const { src, type } of manifest.icons) {
      const icon = await get(src);
      expect([icon.headers.get("content-type"), await icon.text()]).toEqual([type, `The picture ${src.slice(1)}`]);
    }
  } finally {
    await server.stop();
  }
});

test("the page has the themes of the app before anything is shown, and those of F1 when the app says nothing", async () => {
  await Bun.write(`${folder}/page/index.html`, "<html><head><title>Framework1</title></head><body></body></html>");
  await Bun.write(`${folder}/jungle.css`, '@font-face { font-family: Vines; src: local("Consolas"); }\n:root { --f1-frame: #012345; }');
  const themes = [{ key: "jungle", title: "The <jungle>", file: `${folder}/jungle.css` }];
  const read = async (app: App) => {
    const server = await startServer({ app, port: 0, plugins: [], dataFolder: `${folder}/data`, pageFolder: `${folder}/page` });
    try {
      return await Promise.all(["/", "/themes.css", "/app.webmanifest"].map(async (path) => (await fetch(server.address + path)).text()));
    } finally {
      await server.stop();
    }
  };
  const [page, styles, manifest] = await read({ ...zoo, themes });
  expect(page).toContain('f1Themes = [{"key":"jungle","title":"The \\u003cjungle>"}]');
  expect(page).toContain('<link rel="stylesheet" href="/themes.css" />');
  expect(styles).toContain('@scope (:root[data-theme="jungle"])');
  // A font cannot be in a scope.
  expect(styles!.indexOf("@font-face")).toBeLessThan(styles!.indexOf("@layer"));
  expect(styles).toContain(":scope { --f1-frame: #012345; }");
  // What the theme does not say is as in Night.
  expect(JSON.parse(manifest!)).toMatchObject({ theme_color: "#012345", background_color: "#0e1015" });
  expect((await read(zoo))[0]).toContain('[{"key":"night","title":"Night"},{"key":"lagoon","title":"Lagoon"},{"key":"violet","title":"Violet"}]');
  expect(() => appFilesOf({ ...zoo, themes: [{ ...themes[0]!, key: "no good" }] })).toThrow("The key of a theme");
});

test("an app without a page runs its plugins, and nothing is compiled or served for it", async () => {
  const plugin = { ...(await writePlugin(folder, "greeting", { "View.vue": "<template></b></template>" })), serverFile: `${import.meta.dir}/test-plugin.ts` };
  const app: App = { ...zoo, hasPage: false, uiFile: plugin.uiFile };
  const finished = await finishFiles(app, [plugin], `${folder}/finished`);
  expect(existsSync(`${folder}/finished`)).toBe(false);
  const server = await startServer({ ...finished, port: 0, dataFolder: `${folder}/data` });
  const client = await connectApproved(server.address, `${folder}/data`);
  try {
    expect((await fetch(server.address)).status).toBe(426);
    const { outputs } = await client.get("plugin/greeting");
    expect([outputs!.ui, outputs!.uiProblem]).toEqual([undefined, undefined]);
    expect(await client.get("f1/app:outputs.title")).toMatchObject({ value: zoo.title });
  } finally {
    client.close();
    await server.stop();
  }
});

test("everybody can read what the app is, and an app without an icon has none", async () => {
  await Bun.write(`${folder}/page/index.html`, "<title>Framework1</title>");
  const server = await startServer({ app: zoo, port: 0, plugins: [], dataFolder: `${folder}/data`, pageFolder: `${folder}/page` });
  const client = await connectApproved(server.address, `${folder}/data`);
  try {
    const app = appFrom(client);
    // Until F1 has answered.
    expect([app.title, app.groupBy]).toEqual(["Framework1", undefined]);
    await client.subscribe("f1/app").ready;
    expect({ title: app.title, shortTitle: app.shortTitle, icon: app.icon, groupBy: app.groupBy }).toEqual({ title: zoo.title, shortTitle: "Zoo", icon: undefined, groupBy: "animal" });
    expect((await client.get("f1/app")).type).toEqual(["app@1"]);
    expect(await (await fetch(server.address)).text()).not.toContain("icon");
    expect(await (await fetch(`${server.address}/app.webmanifest`)).json()).not.toHaveProperty("icons");
  } finally {
    client.close();
    await server.stop();
  }
});

