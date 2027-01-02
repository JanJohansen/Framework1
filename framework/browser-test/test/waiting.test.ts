import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Needs the browser, so it is a program of its own with a short limit, and what it prints is looked at.
const program = `
import { startBrowser } from ${JSON.stringify(Bun.pathToFileURL(`${import.meta.dir}/../src/browser.ts`).href)};
const browser = await startBrowser(process.argv[2]);
const page = await browser.openPage("about:blank");
await page.evaluate("document.body.innerHTML = '<div style=\\"width: 200px; font: 20px monospace\\">Some words <a href=\\"#there\\">and a link</a></div>'");
await page.click("a", "and a link");
console.log(await page.evaluate("location.hash"));
const messageOf = (waiting) => waiting.then(() => "it came", (error) => error.message.split("\\n")[0]);
console.log(await messageOf(page.waitFor(".first")));
console.log(await messageOf(page.waitFor(".second")));
await browser.close();
`;
const hasBrowser = process.env.F1_TEST_BROWSER !== undefined || process.platform === "win32";

test.skipIf(!hasBrowser)("a link on two lines is clicked, and after one wait in vain the others fail at once", async () => {
  const folder = await mkdtemp(join(tmpdir(), "f1-waiting-"));
  await Bun.write(join(folder, "program.ts"), program);
  const running = Bun.spawn([process.execPath, join(folder, "program.ts"), folder], { env: { ...process.env, F1_TEST_WAIT: "300" }, stdout: "pipe", stderr: "inherit" });
  const lines = (await running.stdout.text()).trim().split("\n");
  // Its output ends a moment before the program does, and Windows removes no folder that something still uses.
  await running.exited;
  while (!(await rm(folder, { recursive: true, force: true }).then(() => true, () => false))) await Bun.sleep(25);
  expect(lines).toEqual(["#there", "Waited 0.3 seconds for .first. The page shows:", "Not waited for .second, since an earlier wait in this part has run into its limit: .first"]);
});
