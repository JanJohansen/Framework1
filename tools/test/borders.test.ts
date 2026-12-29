import { expect, test } from "bun:test";
import { dirname, relative, resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");

/** A package in this repo: where it is, and what it uses that is also in this repo. */
interface OwnPackage {
  readonly name: string;
  /** From the root, such as `plugins/flow/sdk`. */
  readonly folder: string;
  readonly uses: ReadonlySet<string>;
}

const inRepo = (path: string) => relative(root, path).replaceAll("\\", "/");
const filesIn = (pattern: string, folder: string) => [...new Bun.Glob(pattern).scanSync({ cwd: `${root}/${folder}` })].map((path) => `${folder}/${path.replaceAll("\\", "/")}`).filter((path) => !/(^|\/)(node_modules|dist)\//.test(path));

/** Everything that a file asks for by name or by path: imports, and what `import.meta.resolve` finds. */
const wantedBy = (code: string) => [...code.matchAll(/(?:\bfrom|\bimport|\bimport\(|\bimport\.meta\.resolve\(|\brequire\()\s*["']([^"'\n]+)["']/g)].map(([, wanted]) => wanted!);

const manifests = ["framework", "plugins", "apps"].flatMap((folder) => filesIn("**/package.json", folder));
const folders = manifests.map(dirname);
/** The innermost package that a file is in. */
const folderOf = (path: string) => folders.filter((folder) => path === folder || path.startsWith(`${folder}/`)).sort((one, other) => other.length - one.length)[0];

const read = await Promise.all(manifests.map(async (file) => ({ folder: dirname(file), manifest: await Bun.file(`${root}/${file}`).json() })));
const folderByName = new Map<string, string>(read.map(({ folder, manifest }) => [manifest.name, folder]));

const packages: OwnPackage[] = await Promise.all(
  read.map(async ({ folder, manifest }) => {
    const uses = new Set<string>();
    for (const name of Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies })) uses.add(folderByName.get(name) ?? "");
    for (const file of filesIn("**/*.{ts,vue}", folder)) {
      if (folderOf(file) !== folder) continue;
      for (const wanted of wantedBy(await Bun.file(`${root}/${file}`).text())) {
        const name = wanted.split("/").slice(0, wanted.startsWith("@") ? 2 : 1).join("/");
        const used = wanted.startsWith(".") ? folderOf(inRepo(resolve(root, dirname(file), wanted))) : folderByName.get(name);
        uses.add(used ?? "");
      }
    }
    uses.delete("");
    uses.delete(folder);
    return { name: manifest.name, folder, uses };
  }),
);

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
