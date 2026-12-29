import { mkdir, readdir, realpath, rm } from "node:fs/promises";
import { basename, dirname, relative } from "node:path";
import type { InlineConfig, Plugin } from "vite";
import { buildForDailyUse } from "./build-for-daily-use.ts";
import { describeProblem } from "./compile-problem.ts";
import { moveFolder } from "./move-folder.ts";
import { namesInPageVue } from "./page-vue.ts";

const packages = `${import.meta.dir}/../..`;
const web = `${import.meta.dir}/..`;

/** The UI of a plugin, before it has been compiled. */
export interface UiSource {
  /** The name of the plugin. */
  readonly name: string;
  /** The path of the entry point of its UI. */
  readonly uiFile: string;
  /** What its folder among the finished ones is called, when that is not its name. */
  readonly folderName?: string;
  /** The folder of a package. The UI gets the SDKs that this one depends on, when it has none itself. */
  readonly sdksFrom?: string;
}

/**
 * What every finished UI is made with, apart from the plugin itself: the SDK, the way it is compiled, and the versions of Vue
 * and Vite, which are in the `package.json` of the page.
 */
export async function frameworkFingerprint(): Promise<string> {
  return fingerprintOf([`${packages}/sdk/src`, `${packages}/protocol/src`, `${web}/build`], [`${web}/package.json`]);
}

/**
 * Compiles the UI of one plugin on its own, unless that has been done since the plugin, a package that is developed next to it or the framework changed.
 * Returns the path of the finished file, seen from `folder`. It is a JavaScript module, which brings its styles with it and gets Vue from
 * the page. What the plugin loads later with `import()`, and its threads (`?worker`), are files next to it. The path contains what the UI was made from, so it changes with it, and a browser can keep the file for
 * good. Its styles count only in the places that the plugin fills. Nothing is written in the folder of the plugin. If it cannot be done, the error says why in one line, for a person.
 */
export async function compileUiIfNeeded({ name, uiFile, folderName = name, sdksFrom }: UiSource, folder: string, framework: string): Promise<string> {
  const pluginFolder = await packageFolderOf(uiFile);
  const version = hash([framework, relative(pluginFolder, uiFile), await fingerprintOf([pluginFolder, ...(await linkedPackages(pluginFolder)), ...(sdksFrom === undefined ? [] : await sdksOf(sdksFrom))])]);
  const finished = `${folderName}/${version}/index.js`;
  if (await Bun.file(`${folder}/${finished}`).exists()) return finished;

  console.log(`Compiling the UI of ${name}`);
  // Moved to its place when it is complete, so that a compilation that is interrupted leaves nothing that looks finished.
  const unfinished = `${folder}/${folderName}/unfinished-${crypto.randomUUID()}`;
  await mkdir(unfinished, { recursive: true });
  try {
    for (const [path, content] of await compile(name, pluginFolder, uiFile, sdksFrom)) await Bun.write(`${unfinished}/${path}`, content);
    await moveFolder(unfinished, `${folder}/${folderName}/${version}`);
  } catch (error) {
    await rm(unfinished, { recursive: true, force: true });
    throw error;
  }
  const others = (await readdir(`${folder}/${folderName}`)).filter((found) => found !== version);
  await Promise.all(others.map((other) => rm(`${folder}/${folderName}/${other}`, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 })));
  return finished;
}

/** Lets the UI of a plugin that is no package of this repo have the SDKs, which it finds nowhere from its own folder. They are looked for in `folders` as they are at that moment. */
export function findSdksIn(folders: Iterable<string>): Plugin {
  return {
    name: "f1-find-sdks",
    async resolveId(wanted, importer) {
      if (importer === undefined || !/^@[^/]+\/(.*-)?sdk(\/|$)/.test(wanted)) return null;
      for (const from of [importer, ...[...folders].map((folder) => `${folder}/package.json`)]) {
        const found = await this.resolve(wanted, from, { skipSelf: true });
        if (found) return found;
      }
      return null;
    },
  };
}

const sdksOf = async (folder: string) => (await linkedPackages(folder)).filter((linked) => basename(linked) === "sdk");

/** The finished files by their paths. Vite is loaded only when there is something to compile. */
async function compile(name: string, pluginFolder: string, uiFile: string, sdksFrom?: string): Promise<Map<string, string | Uint8Array>> {
  const { default: vue } = await import("@vitejs/plugin-vue");
  const { limitStyles } = await import("./limit-styles.ts");
  const config: InlineConfig = {
    configFile: false,
    envDir: false,
    publicDir: false,
    root: pluginFolder,
    // Files are then found from the one that asks for them, wherever the server has the folder.
    base: "./",
    logLevel: "warn",
    plugins: [vue(), limitStyles(() => name), ...(sdksFrom === undefined ? [] : [findSdksIn([sdksFrom])])],
    // A library normally leaves this to the program that uses it, but nothing else is built after this.
    define: { "process.env.NODE_ENV": '"production"' },
    build: {
      write: false,
      // Windows does not move a folder while a program, such as `bun run dev`, watches a folder inside it.
      assetsDir: "",
      target: "esnext",
      lib: { entry: uiFile, formats: ["es"], fileName: () => "index.js" },
      // The styles of a part that is loaded later are otherwise put with those of the first file.
      cssCodeSplit: true,
      rolldownOptions: { external: ["vue"], output: { chunkFileNames: "[name]-[hash].js" }, checks: { pluginTimings: false } },
    },
  };
  const result = await buildForDailyUse(config).catch((error) => {
    throw new Error(describeProblem(error, pluginFolder));
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((part) => ("output" in part ? part.output : []));
  const files = new Map(outputs.map((file) => [file.fileName, file.type === "chunk" ? file.code : file.source]));
  await requireKnownVue(outputs.flatMap((file) => (file.type === "chunk" ? [file.code] : [])));
  // Vite leaves the styles of a library to the program that uses it. Each file brings its own here.
  for (const file of outputs) {
    if (file.type !== "chunk") continue;
    const styles = [...(file.viteMetadata?.importedCss ?? [])];
    if (styles.length > 0) files.set(file.fileName, withStyles(name, styles.map((path) => asText(files.get(path)!)).join("\n"), file.code));
  }
  for (const path of [...files.keys()]) if (path.endsWith(".css")) files.delete(path);
  return files;
}

/**
 * A browser refuses the whole file if it asks for something that Vue does not have, with a text that few would understand. What is
 * reached through `import * as Vue` is not noticed here.
 */
async function requireKnownVue(files: readonly string[]): Promise<void> {
  const { parseAst } = await import("vite");
  const known = await namesInPageVue();
  const wanted = files.flatMap((code) => parseAst(code).body).flatMap((statement) => {
    if (statement.type === "ImportDeclaration" && statement.source.value === "vue") {
      return statement.specifiers.flatMap((specifier) => (specifier.type === "ImportSpecifier" ? [specifier.imported] : []));
    }
    if (statement.type === "ExportNamedDeclaration" && statement.source?.value === "vue") return statement.specifiers.map(({ local }) => local);
    return [];
  });
  const names = new Set(wanted.map((name) => (name.type === "Identifier" ? name.name : String(name.value))));
  const missing = [...names].filter((name) => !known.has(name));
  if (missing.length > 0) throw new Error(`It needs ${missing.sort().join(" and ")} from Vue, which the version in Framework1 does not have`);
}

/** Whoever loads the file then has its styles too, as when Vite serves the UI while it is being edited. */
function withStyles(name: string, styles: string, code: string): string {
  const put = `const style = document.createElement("style"); style.dataset.plugin = ${JSON.stringify(name)}; style.textContent = ${JSON.stringify(styles)}; document.head.append(style);`;
  return `${code}\n{ ${put} }\n`;
}

function asText(content: string | Uint8Array): string {
  return typeof content === "string" ? content : new TextDecoder().decode(content);
}

/** The folder of the package that the file belongs to, or of the plugin, which is not always a package. */
export async function packageFolderOf(file: string): Promise<string> {
  let folder = dirname(file);
  while (!(await Bun.file(`${folder}/package.json`).exists()) && !(await Bun.file(`${folder}/f1-plugin.json`).exists())) {
    const parent = dirname(folder);
    if (parent === folder) throw new Error(`${file} is not in a package`);
    folder = parent;
  }
  return folder;
}

/**
 * The folders of the packages that a plugin depends on, directly or through another of them, and that are developed on this computer, such as the SDK of
 * another plugin. They are linked, as a workspace does it, and can change without a new version.
 */
async function linkedPackages(pluginFolder: string): Promise<string[]> {
  const found = new Set<string>();
  async function follow(folder: string) {
    const file = Bun.file(`${folder}/package.json`);
    if (!(await file.exists())) return;
    const { dependencies = {} } = (await file.json()) as { dependencies?: Record<string, string> };
    for (const name of Object.keys(dependencies)) {
      const linked = await installedFolder(name, folder);
      if (linked === undefined || found.has(linked) || linked.split(/[\\/]/).includes("node_modules")) continue;
      found.add(linked);
      await follow(linked);
    }
  }
  await follow(pluginFolder);
  return [...found].sort();
}

/** Where a package really is, looked for as an import does it. */
async function installedFolder(name: string, from: string): Promise<string | undefined> {
  const folder = await realpath(`${from}/node_modules/${name}`).catch(() => undefined);
  const parent = dirname(from);
  return folder ?? (parent === from ? undefined : installedFolder(name, parent));
}

/** Changes when a file in one of the folders is added, removed, renamed or edited. What is installed in them is not looked at. */
async function fingerprintOf(folders: readonly string[], files: readonly string[] = []): Promise<string> {
  const inFolders = folders.map((folder) => {
    const paths = [...new Bun.Glob("**/*").scanSync({ cwd: folder })].map((path) => path.replaceAll("\\", "/"));
    return paths.filter((path) => !path.split("/").includes("node_modules")).sort().map((path) => ({ path, file: `${folder}/${path}` }));
  });
  const all = [...inFolders.flat(), ...files.map((file) => ({ path: basename(file), file }))];
  return hash(await Promise.all(all.map(async ({ path, file }) => `${path} ${hash([await Bun.file(file).bytes()])}`)));
}

function hash(parts: readonly (string | Uint8Array)[]): string {
  const hasher = new Bun.CryptoHasher("sha256");
  for (const part of parts) hasher.update(part).update("\n");
  return hasher.digest("hex").slice(0, 16);
}
