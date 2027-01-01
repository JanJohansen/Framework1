// @always It reads the browser tests of all apps.
import { expect, test } from "bun:test";
import { allTests, testsFor, testsOf, type Repo, type Selection, type TestFile } from "../affected.ts";
import { pluginsIn, readRepo, root } from "../modules.ts";

const pack = (folder: string, ...uses: string[]) => ({ name: folder, folder, uses: new Set(uses) });
const plain = (file: string, more: Partial<TestFile> = {}): TestFile => ({ file, isBrowser: false, isAlways: false, plugins: undefined, helpers: new Set(), uses: new Set(), ...more });
const browser = (part: string, plugins?: string[], more: Partial<TestFile> = {}) => plain(`apps/home/browser-test/${part}.browser.ts`, { isBrowser: true, plugins, helpers: new Set(["apps/home/browser-test/home.ts"]), ...more });

/** A small repo, in which the plugin `flow` has an SDK that `speech` uses. */
const repo: Repo = {
  packages: [
    pack("framework/core"),
    pack("plugins/flow", "plugins/flow/sdk", "framework/core"),
    pack("plugins/flow/sdk", "framework/core"),
    pack("plugins/speech", "plugins/flow/sdk"),
    pack("plugins/video", "framework/core"),
    pack("apps/home", "framework/core", "plugins/flow/sdk"),
    pack("apps/home/plugins/lamps", "framework/core"),
    pack("apps/shop", "framework/core"),
    pack("apps/shop/ui"),
  ],
  tests: [
    plain("framework/core/test/hub.test.ts"),
    plain("plugins/flow/test/engine.test.ts"),
    plain("plugins/speech/test/voices.test.ts"),
    plain("apps/home/test/app.test.ts"),
    plain("tools/test/room.test.ts"),
    plain("tools/test/borders.test.ts", { isAlways: true }),
    browser("flow-tree", ["flow"]),
    browser("voices", ["speech"]),
    browser("cameras", ["video"], { helpers: new Set(["apps/home/browser-test/home.ts", "apps/home/browser-test/camera-home.ts"]) }),
    browser("look", []),
    browser("wave", [], { uses: new Set(["plugins/speech"]) }),
    browser("silent"),
    plain("apps/shop/browser-test/shop.browser.ts", { isBrowser: true, plugins: [] }),
  ],
  runners: new Set(["tools/verify.ts"]),
};

const nameOf = (file: string) => file.split("/").at(-1)!.replace(/\.(test|browser)\.ts$/, "");
const names = ({ chosen }: Selection) => chosen.map(({ test }) => nameOf(test.file)).sort();
const all = repo.tests.map(({ file }) => nameOf(file)).sort();

test("documents affect nothing, wherever they are", () => {
  const { chosen, needsCheck } = testsFor(repo, ["README.md", "docs/design/picture.png", "plan/README.md", "apps/home/GLOSSARY.md", ".claude/skills/tdd/SKILL.md", ".gitignore"]);
  expect(chosen).toEqual([]);
  expect(needsCheck).toBe(false);
  expect(testsFor(repo, []).needsCheck).toBe(false);
});

test("a change to the framework, to how the tests run, to the whole repo or to something unknown affects everything", () => {
  for (const file of ["framework/core/src/hub.ts", "tools/verify.ts", "package.json", "bun.lock", "plugins/removed/src/main.ts", "something-new.ts"]) expect(names(testsFor(repo, [file]))).toEqual(all);
});

test("a plugin affects its own tests, the tests of the apps that have it and the browser tests that use it. What says nothing always runs", () => {
  expect(names(testsFor(repo, ["plugins/speech/src/main.ts"]))).toEqual(["app", "borders", "silent", "voices", "voices", "wave"]);
});

test("an SDK also affects what uses it, but not every browser test of an app that depends on it", () => {
  expect(names(testsFor(repo, ["plugins/flow/sdk/src/index.ts"]))).toEqual(["app", "borders", "engine", "flow-tree", "silent", "voices", "voices", "wave"]);
});

test("an app affects its own tests and browser tests, and those of no other app", () => {
  expect(names(testsFor(repo, ["apps/home/src/app.ts"]))).toEqual(["app", "borders", "cameras", "flow-tree", "look", "silent", "voices", "wave"]);
  expect(names(testsFor(repo, ["apps/shop/ui/src/Logo.vue"]))).toEqual(["borders", "shop", "silent"]);
});

test("a changed test runs by itself, and a helper affects the browser tests that import it", () => {
  expect(names(testsFor(repo, ["framework/core/test/hub.test.ts"]))).toEqual(["borders", "hub", "silent"]);
  expect(names(testsFor(repo, ["apps/home/browser-test/look.browser.ts"]))).toEqual(["borders", "look", "silent"]);
  expect(names(testsFor(repo, ["apps/home/browser-test/camera-home.ts"]))).toEqual(["borders", "cameras", "silent"]);
});

test("a tool affects the tests of the tools, and what no test here can try affects only the type check", () => {
  expect(names(testsFor(repo, ["tools/load.ts"]))).toEqual(["borders", "room", "silent"]);
  const { chosen, needsCheck } = testsFor(repo, ["apps/home/docker/test/f1.docker.ts", ".github/workflows/tests.yml", "tools/pictures/tour.ts"]);
  expect(chosen).toEqual([]);
  expect(needsCheck).toBe(true);
});

test("each test that is chosen has its segment and the reason", () => {
  const { chosen } = testsFor(repo, ["plugins/flow/sdk/src/index.ts"]);
  const why = (name: string) => chosen.filter(({ test }) => nameOf(test.file) === name).map(({ segment, reason }) => `${segment}: ${reason}`);
  expect(why("engine")).toEqual(["flow: plugins/flow/sdk/src/index.ts has changed"]);
  expect(why("voices")).toEqual(["speech: it uses flow, where plugins/flow/sdk/src/index.ts has changed", "browser tests of home: they use speech"]);
  expect(why("silent")).toEqual(["browser tests of home: they do not say which plugins they use"]);
});

test("a segment can be asked for by its name, and a wrong name is told", () => {
  expect(names(testsOf(repo, ["speech"]))).toEqual(["voices", "voices", "wave"]);
  expect(names(testsOf(repo, ["home"]))).toEqual(["app", "cameras", "flow-tree", "look", "silent", "voices", "wave"]);
  expect(names(testsOf(repo, ["framework", "tools"]))).toEqual(["borders", "hub", "room"]);
  expect(() => testsOf(repo, ["speach"])).toThrow("There is no segment called speach. There are: flow, framework, home, lamps, shop, speech, tools, video");
  expect(names(allTests(repo))).toEqual(all);
});

const real = await readRepo();

test("in this repo, a change to Speech leaves out most of the browser tests, and includes its own", () => {
  const parts = testsFor(real, ["plugins/speech/src/plugin-server/main.ts"]).chosen.filter(({ test }) => test.isBrowser).map(({ test }) => nameOf(test.file));
  expect(parts).toContain("speech");
  expect(parts).toContain("talking");
  expect(parts).not.toContain("flow-tree");
  expect(parts.length).toBeLessThan(real.tests.filter(({ isBrowser }) => isBrowser).length / 2);
});

test("each browser test names only plugins that its app can have, and names those whose pages it opens and whose objects it calls", async () => {
  const wrong: string[] = [];
  for (const { file, isBrowser, plugins } of real.tests) {
    if (!isBrowser || plugins === undefined) continue;
    const possible = pluginsIn(real.packages, file.split("/")[1]!).map(({ name }) => name);
    wrong.push(...plugins.filter((name) => !possible.includes(name)).map((name) => `${file} names ${name}, which its app does not have`));
    const code = await Bun.file(`${root}/${file}`).text();
    const used = new Set([...code.matchAll(/#\/([a-z-]+)|(?:call|get|set|configure|sendStream)\(["'`]([a-z-]+)\//g)].map(([, page, owner]) => (page ?? owner)!));
    wrong.push(...[...used].filter((name) => possible.includes(name) && !plugins.includes(name)).map((name) => `${file} uses ${name}, and does not name it`));
  }
  expect(wrong).toEqual([]);
});
