/** Reads which packages and tests this repo has and what each uses, from their imports. The test of the module borders and `bun run verify` build on it. */
import { dirname, relative, resolve } from "node:path";
import type { Repo, TestFile } from "./affected.ts";

export const root = resolve(import.meta.dir, "..").replaceAll("\\", "/");

/** A package in this repo: where it is, and what it uses that is also in this repo. */
export interface OwnPackage {
  readonly name: string;
  /** From the root, such as `plugins/flow/sdk`. */
  readonly folder: string;
  /** The folders of other packages. */
  readonly uses: ReadonlySet<string>;
}

/** The files in a folder of the repo that fit a pattern, from the root, without what is installed or made. */
export const filesIn = (pattern: string, folder: string) =>
  [...new Bun.Glob(pattern).scanSync({ cwd: `${root}/${folder}` })].map((path) => `${folder}/${path.replaceAll("\\", "/")}`).filter((path) => !/(^|\/)(node_modules|dist|data)\//.test(path)).sort();

/** Everything that a file asks for by name or by path: imports, and what `import.meta.resolve` finds. */
export const wantedBy = (code: string) => [...code.matchAll(/(?:\bfrom|\bimport|\bimport\(|\bimport\.meta\.resolve\(|\brequire\()\s*["']([^"'\n]+)["']/g)].map(([, wanted]) => wanted!);

/** The innermost package that a file is in. */
export const packageOf = <Package extends { folder: string }>(packages: readonly Package[], path: string) =>
  packages.filter(({ folder }) => path === folder || path.startsWith(`${folder}/`)).sort((one, other) => other.folder.length - one.folder.length)[0];

/** The plugins that an app can have: the generic ones, and its own. */
export const pluginsIn = (packages: readonly OwnPackage[], app: string) =>
  packages.flatMap(({ folder }) => (new RegExp(`^(?:apps/${app}/)?plugins/([^/]+)$`).exec(folder) ? [{ name: folder.split("/").at(-1)!, folder }] : []));

const textOf = (file: string) => Bun.file(`${root}/${file}`).text();
const pathFrom = (file: string, wanted: string) => relative(root, resolve(root, dirname(file), wanted)).replaceAll("\\", "/");

export async function readPackages(): Promise<OwnPackage[]> {
  const manifests = ["framework", "plugins", "apps"].flatMap((folder) => filesIn("**/package.json", folder));
  const read = await Promise.all(manifests.map(async (file) => ({ folder: dirname(file), manifest: JSON.parse(await textOf(file)) })));
  const folderByName = new Map<string, string>(read.map(({ folder, manifest }) => [manifest.name, folder]));
  return Promise.all(
    read.map(async ({ folder, manifest }) => {
      const uses = new Set<string>();
      for (const name of Object.keys({ ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies })) uses.add(folderByName.get(name) ?? "");
      for (const file of filesIn("**/*.{ts,vue}", folder)) {
        if (packageOf(read, file)?.folder === folder) for (const used of usedBy(file, await textOf(file), read, folderByName)) uses.add(used);
      }
      uses.delete("");
      uses.delete(folder);
      return { name: manifest.name, folder, uses };
    }),
  );
}

/** The folders of the packages that a file imports something from. */
function usedBy(file: string, code: string, packages: readonly { folder: string }[], folderByName: ReadonlyMap<string, string>): string[] {
  return wantedBy(code).flatMap((wanted) => {
    const name = wanted.split("/").slice(0, wanted.startsWith("@") ? 2 : 1).join("/");
    return (wanted.startsWith(".") ? packageOf(packages, pathFrom(file, wanted))?.folder : folderByName.get(name)) ?? [];
  });
}

/** The packages, the tests and the programs that run them. */
export async function readRepo(): Promise<Repo> {
  const packages = await readPackages();
  const folderByName = new Map(packages.map(({ name, folder }) => [name, folder]));
  const files = ["framework", "plugins", "apps", "tools"].flatMap((folder) => filesIn("**/*.{test,browser}.ts", folder)).filter((file) => /\/(test\/.*\.test|browser-test\/[^/]+\.browser)\.ts$/.test(file));
  const tests = await Promise.all(
    files.map(async (file): Promise<TestFile> => {
      const code = await textOf(file);
      const isBrowser = file.endsWith(".browser.ts");
      // A comment of its own, such as `// @plugins explorer, flow`, or `// @plugins none`.
      const named = /^\/\/ @plugins (.+)$/m.exec(code)?.[1]?.trim();
      const plugins = named === undefined ? undefined : named === "none" ? [] : named.split(/,\s*/);
      if (!isBrowser) return { file, isBrowser, isAlways: /^\/\/ @always\b/m.test(code), plugins, helpers: new Set(), uses: new Set() };
      // What a helper imports does not count, since all tests of Home 1 would otherwise use every plugin that has something made-up.
      const uses = new Set(usedBy(file, code, packages, folderByName));
      uses.delete(packageOf(packages, file)!.folder);
      return { file, isBrowser, isAlways: false, plugins, helpers: await reachedFrom(file, (path) => dirname(path) === dirname(file)), uses };
    }),
  );
  const runners = new Set<string>();
  for (const runner of ["tools/verify.ts", "tools/test.ts", "tools/browser-tests.ts"]) for (const file of [runner, ...(await reachedFrom(runner, (path) => path.startsWith("tools/")))]) runners.add(file);
  return { packages, tests, runners };
}

/** The files that a file imports by path, and those that they import, as long as they are where `isWanted` says. */
async function reachedFrom(file: string, isWanted: (path: string) => boolean, reached = new Set<string>()): Promise<Set<string>> {
  for (const wanted of wantedBy(await textOf(file))) {
    const path = wanted.startsWith(".") ? pathFrom(file, wanted) : "";
    // A browser test can have the code of a made-up plugin in it, whose files are not there.
    if (!isWanted(path) || reached.has(path) || !(await Bun.file(`${root}/${path}`).exists())) continue;
    reached.add(path);
    await reachedFrom(path, isWanted, reached);
  }
  return reached;
}
