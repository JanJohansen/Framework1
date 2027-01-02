/**
 * Takes pictures of the finished page, for somebody to look at. All of F1 is started with a made-up home, and
 * nothing reaches the real one. `bun run pictures dashboards` follows the steps in `pictures/dashboards.ts`,
 * and prints where the pictures are. A path to a file with steps works too, for steps that are not kept.
 */
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type { Page, TestApp } from "../framework/browser-test/src/index.ts";
import { startTestHome, type TestHome } from "../apps/home/browser-test/home.ts";
import { leaveRoom } from "./leave-room.ts";
import { fillHome, type Owner } from "./made-up-home.ts";
import { noteSlowMoments } from "./slow-moments.ts";
import { testFiles, useTestFolder } from "./test-folder.ts";

/** What the steps get. They are the default export of their file. A file with steps for another app than Home 1 also exports `startApp`, and gets that app without made-up objects. */
export interface PictureTools {
  /** Belongs to an administrator. */
  page: Page;
  home: TestHome | TestApp;
  /** A client that owns some of the made-up objects, and can announce more. */
  owner: Owner;
  /** Saves a picture, and says whether something is wider than the place it has. It is of `page`, unless another one is given, such as that of a guest. */
  takePicture(name: string, of?: Page): Promise<void>;
}

/** In milliseconds. Until what moves has come to rest. */
const settlingTime = 350;

/** How much wider the page and its main parts are than the place they have, in pixels. */
const findTooWide = `(() => {
  const parts = [...document.querySelectorAll(".content, .inside, .panel")].filter((part) => part.scrollWidth > part.clientWidth + 1);
  const found = parts.map((part) => part.className + " by " + (part.scrollWidth - part.clientWidth));
  const page = document.documentElement.scrollWidth - innerWidth;
  return (page > 0 ? ["the page by " + page, ...found] : found).join(", ");
})()`;

noteSlowMoments();
leaveRoom();
useTestFolder();
const wanted = process.argv[2];
if (!wanted) throw new Error("Say which steps to follow, such as `bun run pictures dashboards`");
const file = wanted.endsWith(".ts") ? resolve(wanted) : `${import.meta.dir}/pictures/${wanted}.ts`;
const { default: followSteps, startApp } = (await import(file)) as { default(tools: PictureTools): Promise<void>; startApp?(): Promise<TestApp> };

const folder = `${testFiles}/pictures`;
await mkdir(folder, { recursive: true });
const home: TestHome | TestApp = startApp ? await startApp() : await startTestHome();
let exitCode = 0;
try {
  const owner = await home.connectAdministrator("office");
  if (!startApp) await fillHome(home as TestHome, owner);
  const page = await home.openAsAdministrator();
  await followSteps({
    page,
    home,
    owner,
    async takePicture(name, of = page) {
      await Bun.sleep(settlingTime);
      const path = resolve(folder, `${name}.png`);
      await of.savePicture(path);
      const tooWide = await of.evaluate(findTooWide);
      console.log(`${path}${tooWide ? `  TOO WIDE: ${tooWide}` : ""}`);
    },
  });
} catch (error) {
  console.error(error);
  exitCode = 1;
}
// Also fails if the console of the page has had a warning or an error.
await home.stop().catch((error) => {
  console.error(error);
  exitCode = 1;
});
process.exit(exitCode);
