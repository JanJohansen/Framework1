/**
 * Finds the tests that a change can affect, from what the packages import. `bun run verify` uses it. A browser test loads its plugins when it runs, which no import shows, so it
 * names those that it is about in a comment: `// @plugins explorer, flow`, or `// @plugins none`. One that names none always runs, and so does another test with `// @always`.
 *
 * It is careful where it does not know: what it cannot place affects everything. All tests run on GitHub after each push anyway.
 */
import { packageOf, pluginsIn, type OwnPackage } from "./modules.ts";

export interface TestFile {
  /** From the root of the repo. */
  readonly file: string;
  readonly isBrowser: boolean;
  /** Whether it runs after every change, since it reads files from all over the repo. */
  readonly isAlways: boolean;
  /** The plugins that a browser test is about. Undefined when it does not say. */
  readonly plugins: readonly string[] | undefined;
  /** The files next to a browser test that it imports, such as `home.ts`. */
  readonly helpers: ReadonlySet<string>;
  /** The packages that a browser test imports something from by itself. */
  readonly uses: ReadonlySet<string>;
}

/** What is in the repo. `readRepo` reads it. */
export interface Repo {
  readonly packages: readonly OwnPackage[];
  readonly tests: readonly TestFile[];
  /** The tools that run the tests. */
  readonly runners: ReadonlySet<string>;
}

export interface ChosenTest {
  readonly test: TestFile;
  /** What the test belongs to, such as `speech` or `browser tests of home`. */
  readonly segment: string;
  /** Why it runs. */
  readonly reason: string;
}

export interface Selection {
  readonly chosen: readonly ChosenTest[];
  /** Whether the type check is to run, which it is for all but documents. */
  readonly needsCheck: boolean;
}

/** What nothing in F1 and no test reads. */
const isDocument = (file: string) => /^(docs|plan|\.claude)\//.test(file) || file.endsWith(".md") || file === ".gitignore";
/** What only GitHub, Docker or somebody who looks at pictures can try. */
const isTriedElsewhere = (file: string) => /^(\.github|tools\/pictures|apps\/[^/]+\/docker)\//.test(file);
const isTest = (file: string) => /\.(test|browser)\.ts$/.test(file);
const appOf = (file: string) => /^apps\/([^/]+)\//.exec(`${file}/`)?.[1];

/** The plugin, the app, `framework` or `tools` that a file or a folder is in. An SDK belongs to its plugin. */
function segmentOf(file: string): string {
  const [first, second, third, fourth] = file.split("/");
  if (first === "plugins") return second!;
  if (first === "apps") return third === "plugins" ? fourth! : second!;
  return first!;
}

const choose = (test: TestFile, reason: string): ChosenTest => ({ test, segment: test.isBrowser ? `browser tests of ${appOf(test.file)}` : segmentOf(test.file), reason });

export function allTests({ tests }: Repo, reason = "everything was asked for"): Selection {
  return { chosen: tests.map((test) => choose(test, reason)), needsCheck: true };
}

/** The tests of the segments with these names, and the browser tests that use them. */
export function testsOf(repo: Repo, names: readonly string[]): Selection {
  const known = [...new Set([...repo.packages.map(({ folder }) => segmentOf(folder)), "tools"])].sort();
  const unknown = names.filter((name) => !known.includes(name));
  if (unknown.length > 0) throw new Error(`There is no segment called ${unknown.join(" or ")}. There are: ${known.join(", ")}`);
  const isOf = ({ file, isBrowser, plugins, uses }: TestFile) =>
    isBrowser ? names.some((name) => name === appOf(file) || plugins?.includes(name) || [...uses].some((folder) => segmentOf(folder) === name && name !== "framework")) : names.includes(segmentOf(file));
  return { chosen: repo.tests.filter(isOf).map((test) => choose(test, "it was asked for")), needsCheck: true };
}

/** The tests that a change of these files can affect. A file that was removed is one of them too. */
export function testsFor(repo: Repo, changed: readonly string[]): Selection {
  const files = changed.filter((file) => !isDocument(file));
  const tried = files.filter((file) => !isTriedElsewhere(file));
  if (tried.length === 0) return { chosen: [], needsCheck: files.length > 0 };

  /** Each package that is affected, and why. */
  const reasons = new Map<string, string>();
  for (const file of tried) {
    // A test that has changed affects only itself, and a helper of browser tests only those that import it.
    if (isTest(file) || /^apps\/[^/]+\/browser-test\//.test(file)) continue;
    if (file.startsWith("tools/") && !repo.runners.has(file)) continue;
    const changedPackage = packageOf(repo.packages, file);
    if (!changedPackage || file.startsWith("framework/")) return allTests(repo, `${file} has changed, which can affect everything`);
    if (!reasons.has(changedPackage.folder)) reasons.set(changedPackage.folder, `${file} has changed`);
  }
  // Before what uses them is added: an app depends on all SDKs, and that alone says nothing about its browser tests.
  const changedApps = new Map([...reasons].filter(([folder]) => /^apps\/[^/]+(\/ui)?$/.test(folder)).map(([folder, reason]) => [appOf(folder)!, reason]));
  // A package that is added to the map while it is gone through is gone through as well.
  for (const [folder, reason] of reasons) {
    const origin = reason.startsWith("it uses") ? reason.slice(reason.indexOf("where ") + 6) : reason;
    for (const user of repo.packages) if (user.uses.has(folder) && !reasons.has(user.folder)) reasons.set(user.folder, segmentOf(user.folder) === segmentOf(folder) ? reason : `it uses ${segmentOf(folder)}, where ${origin}`);
  }

  function reasonFor({ file, isBrowser, isAlways, plugins, helpers, uses }: TestFile): string | undefined {
    if (tried.includes(file)) return "the test has changed";
    if (isAlways) return "it runs after every change";
    const app = appOf(file);
    const ofApp = app === undefined ? [] : pluginsIn(repo.packages, app);
    if (!isBrowser) {
      if (file.startsWith("tools/")) return tried.find((changedFile) => changedFile.startsWith("tools/") && !isTest(changedFile)) && "a tool has changed";
      const own = packageOf(repo.packages, file)!.folder;
      const plugin = own === `apps/${app}` ? ofApp.find(({ folder }) => reasons.has(folder)) : undefined;
      return reasons.get(own) ?? (plugin && `the app has ${plugin.name}, which is affected`);
    }
    if (plugins === undefined) return "they do not say which plugins they use";
    const helper = tried.find((changedFile) => helpers.has(changedFile));
    if (helper) return `${helper} has changed`;
    if (changedApps.has(app!)) return changedApps.get(app!);
    const used = [...ofApp.filter(({ name }) => plugins.includes(name)).map(({ folder }) => folder), ...uses].find((folder) => reasons.has(folder));
    return used && `they use ${segmentOf(used)}`;
  }

  return {
    chosen: repo.tests.flatMap((test) => {
      const reason = reasonFor(test);
      return reason === undefined ? [] : [choose(test, reason)];
    }),
    needsCheck: true,
  };
}
