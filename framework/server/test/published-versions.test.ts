import { afterEach, beforeEach, expect, test } from "bun:test";
import { publishedVersions } from "../src/published-versions.ts";

/** What a made-up GitHub has: the commit that the latest image is made from, and the commits since the one that runs, the oldest first. */
let latest: string;
let commits: string[];
let status: string;
let isGone: boolean;
let asked: string[];
/** Whether GitHub says that it does not have this, although it has published it. */
let isMissing: (path: string) => boolean;
let github: Bun.Server<undefined>;
let end = () => {};

beforeEach(() => {
  [latest, commits, status, isGone, asked] = ["a1", [], "ahead", false, []];
  isMissing = () => false;
  github = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: answer });
});
afterEach(async () => {
  end();
  await github.stop(true);
});

function answer(request: Request): Response {
  const { pathname } = new URL(request.url);
  asked.push(pathname);
  if (isGone) return new Response("Down", { status: 503 });
  if (pathname === "/token") return Response.json({ token: "anybody" });
  if (pathname.startsWith("/v2/")) {
    if (request.headers.get("authorization") !== "Bearer anybody") return new Response("Who?", { status: 401 });
    const what = pathname.replace("/v2/someone/zoo/", "");
    if (isMissing(what)) return new Response("Not found", { status: 404 });
    if (["manifests/latest", `manifests/${latest}`, `manifests/sha256:list-${latest}`].includes(what)) {
      const manifests = [{ digest: "sha256:other", platform: { os: "unknown", architecture: "unknown" } }, { digest: `sha256:image-${latest}`, platform: { os: "linux", architecture: "amd64" } }];
      return Response.json({ manifests }, { headers: { "docker-content-digest": `sha256:list-${latest}` } });
    }
    if (what === `manifests/sha256:image-${latest}`) return Response.json({ config: { digest: "sha256:about" }, layers: [{ digest: "sha256:layer" }] });
    if (what === "blobs/sha256:layer") return new Response("Files");
    if (what === "blobs/sha256:about") return Response.json({ config: { Labels: { "org.opencontainers.image.revision": latest } } });
  }
  if (pathname === `/repos/Someone/Zoo/compare/a1...${latest}`) return Response.json({ status, commits: commits.map((message) => ({ commit: { message } })) });
  return new Response("Not found", { status: 404 });
}

/** Looks from now on, and tells how often something was new. */
function look(lookEvery = 5) {
  const address = github.url.origin;
  const versions = publishedVersions({ running: "a1", image: "someone/zoo", repo: "Someone/Zoo", registry: address, api: address, lookEvery, confirmEvery: lookEvery });
  const told = { count: 0 };
  end = versions.onChange(() => void told.count++);
  return { versions, told };
}
async function until(isTrue: () => unknown) {
  while (!(await isTrue())) await Bun.sleep(5);
}

test("a new image is found, with the first line of each commit since the one that runs, the latest first", async () => {
  const { versions, told } = look();
  await until(() => asked.length > 8);
  expect(await versions.newsSince("a1")).toEqual([]);
  expect(told.count).toBe(0);
  commits = ["The second\n\nMore about it", "The third"];
  latest = "c3";
  await until(() => told.count > 0);
  expect(await versions.newsSince("a1")).toEqual(["The third", "The second"]);
  expect(await versions.current()).toBe("c3");
});

test("GitHub is only asked about the commits when there is another image", async () => {
  [latest, commits] = ["b2", ["New"]];
  look();
  await until(() => asked.filter((path) => path.endsWith("manifests/latest")).length > 4);
  expect(asked.filter((path) => path.includes("/compare/")).length).toBe(1);
});

test.each(["manifests/b2", "manifests/sha256:list-b2", "manifests/sha256:image-b2", "blobs/sha256:layer"])("nothing is said about a version while %s cannot be downloaded", async (part) => {
  [latest, commits] = ["b2", ["New"]];
  isMissing = (what) => what === part;
  const { versions, told } = look();
  const looks = () => asked.filter((path) => path.endsWith("manifests/latest")).length;
  await until(() => looks() > 4);
  expect(await versions.newsSince("a1")).toEqual([]);
  expect(await versions.current()).toBe("a1");
  expect(told.count).toBe(0);
  isMissing = () => false;
  await until(() => told.count > 0);
  expect(await versions.newsSince("a1")).toEqual(["New"]);
  expect(await versions.current()).toBe("b2");
});

test("a version is not told about while GitHub only has it some of the times that it is asked", async () => {
  [latest, commits] = ["b2", ["New"]];
  let times = 0;
  isMissing = (what) => what === "manifests/b2" && ++times % 4 === 0;
  const { versions, told } = look();
  await until(() => times > 20);
  expect(await versions.newsSince("a1")).toEqual([]);
  expect(told.count).toBe(0);
});

test("a version is told about only when it could be downloaded two times in a row", async () => {
  [latest, commits] = ["b2", ["New"]];
  /** Whether it was there, for each time that F1 has looked. */
  const looks = [true, false, true, true];
  let timesLooked = -1;
  isMissing = (what) => {
    if (what === "manifests/latest") timesLooked++;
    return what === "manifests/b2" && !(looks[timesLooked] ?? true);
  };
  const { told } = look();
  await until(() => told.count > 0);
  expect(timesLooked).toBeGreaterThanOrEqual(3);
});

test("an image that is older than what runs is no new version", async () => {
  [latest, status] = ["b2", "behind"];
  const { versions } = look();
  await until(() => asked.filter((path) => path.endsWith("manifests/latest")).length > 1);
  expect(await versions.newsSince("a1")).toEqual([]);
});

test("F1 does not wait for GitHub, says when it cannot be reached, and finds it again", async () => {
  isGone = true;
  const { versions, told } = look();
  expect(await versions.newsSince("a1")).toEqual([]);
  await until(() => told.count > 0);
  await expect(versions.newsSince("a1")).rejects.toThrow("503");
  [latest, commits, isGone] = ["b2", ["New"], false];
  await until(() => versions.newsSince("a1").then((news) => news.length === 1, () => false));
});

test("that GitHub does not find the latest image is told about only when it goes on", async () => {
  let times = 0;
  let mostTimes = 2;
  isMissing = (what) => what === "manifests/latest" && ++times <= mostTimes;
  const { versions, told } = look();
  await until(() => times > 6);
  expect(told.count).toBe(0);
  mostTimes = Infinity;
  await until(() => told.count > 0);
  await expect(versions.newsSince("a1")).rejects.toThrow("404");
});

test("nothing is asked any more when it has ended", async () => {
  look();
  await until(() => asked.length > 0);
  end();
  await Bun.sleep(30);
  const before = asked.length;
  await Bun.sleep(30);
  expect(asked.length).toBe(before);
});
