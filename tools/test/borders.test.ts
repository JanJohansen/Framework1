// @always It reads the imports of the whole repo.
import { expect, test } from "bun:test";
import { filesIn, readPackages, root, wantedBy } from "../modules.ts";

const packages = await readPackages();

/** Each use that is not allowed, such as `framework/core uses plugins/flow`. */
const usesThat = (isOf: (folder: string) => boolean, isWrong: (used: string, folder: string) => boolean) =>
  packages.filter(({ folder }) => isOf(folder)).flatMap(({ folder, uses }) => [...uses].filter((used) => isWrong(used, folder)).map((used) => `${folder} uses ${used}`));

const isIn = (part: string) => (folder: string) => folder.startsWith(`${part}/`);
const isPlugin = (folder: string) => /^(apps\/[^/]+\/)?plugins\//.test(folder);
const isSdk = (folder: string) => folder.endsWith("/sdk");
/** The app that a folder belongs to, if it belongs to one. */
const appOf = (folder: string) => /^apps\/([^/]+)/.exec(folder)?.[1];

test("all packages are found, and what they use", () => {
  expect(packages.length).toBeGreaterThan(15);
  expect([...packages.find(({ name }) => name === "@home/app")!.uses]).toContain("framework/server");
});

test("the main frame of F1 knows only what any other main frame gets, and nothing of the page loader", async () => {
  const wrong: string[] = [];
  for (const file of filesIn("src/frame/**/*.{ts,vue}", "framework/main-frame")) {
    const wanted = wantedBy(await Bun.file(`${root}/${file}`).text());
    wrong.push(...wanted.filter((path) => path.startsWith(".") && !path.startsWith("./") && path !== "../remembered.ts").map((path) => `${file} uses ${path}`));
  }
  expect(wrong).toEqual([]);
});

test("the framework uses no plugin and no app", () => {
  expect(usesThat(isIn("framework"), (used) => !isIn("framework")(used))).toEqual([]);
});

test("the generic plugins use no app, and an app uses no other app", () => {
  expect(usesThat(isIn("plugins"), (used) => appOf(used) !== undefined)).toEqual([]);
  expect(usesThat(isIn("apps"), (used, folder) => appOf(used) !== undefined && appOf(used) !== appOf(folder))).toEqual([]);
});

test("a plugin uses only SDK packages, and the hub for tests", () => {
  expect(usesThat(isPlugin, (used) => !isSdk(used) && used !== "framework/test-hub")).toEqual([]);
});
