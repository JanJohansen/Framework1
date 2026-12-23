// PROTOTYPE. Tries all versions in Edge, prints what works, and saves pictures in `apps/server/dist/prototype`.
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startBrowser } from "./browser-test/browser.ts";
import { startPrototype } from "./prototype.ts";

const pictures = `${import.meta.dir}/dist/prototype`;
await mkdir(pictures, { recursive: true });
const { address, stop } = await startPrototype(0);
const browser = await startBrowser(await mkdtemp(`${tmpdir()}/f1-prototype-check-`));
const check = (what: string, ok: unknown, detail: unknown = "") => console.log(`${ok ? "OK    " : "FAILED"} ${what} ${detail}`);

async function tryVariant(variant: string) {
  const page = await browser.openPage(`${address}/?variant=${variant}#/explorer`);
  try {
    await page.waitFor("main .content", "Home Assistant");
    await Bun.sleep(400);
    await page.savePicture(`${pictures}/${variant}-1-all.png`);
    await page.click(".content button", "Kitchen tablet");
    await page.waitFor("aside.right", "client/kitchen-tablet");
    await page.savePicture(`${pictures}/${variant}-2-program.png`);
    await page.click("aside.left button", "Night script");
    await page.waitFor("aside.right", "flow/script-1");
    check(`${variant}: only the path is drawn`, !(await page.evaluate(`document.querySelector("main .content").innerText`)).includes("Heating"));
    await page.savePicture(`${pictures}/${variant}-3-log.png`);
    await page.click("aside.right label", "This browser");
    await page.click("aside.right label", "Kitchen tablet");
    await page.waitFor("aside.right", "not sent, nobody subscribes");
    await page.savePicture(`${pictures}/${variant}-4-nobody.png`);
    await page.click("aside.left button", "All programs");
    await page.click("header label", "Show those");
    await page.waitFor(".content", "Old phone");
    await page.click(".prototype-bar label");
    await page.waitFor(".content", "Attic sensor");
    await Bun.sleep(200);
    await page.savePicture(`${pictures}/${variant}-5-many.png`);
    const overlapping = await page.evaluate(`(() => { const boxes = [...document.querySelectorAll(".content .area button")].map((one) => one.getBoundingClientRect()); return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)).length; })()`);
    check(`${variant}: no programs lie on top of each other with 26 of them`, overlapping === 0, overlapping);
    await page.click(".prototype-bar label");
    await page.resize(390, 780);
    await Bun.sleep(400);
    await page.savePicture(`${pictures}/${variant}-6-phone.png`);
    check(`${variant}: the page is not wider than a phone`, (await page.evaluate("document.documentElement.scrollWidth")) <= 390);
  } catch (error) {
    check(`${variant}: could be used`, false, (error as Error).message.slice(0, 1500));
  }
  check(`${variant}: nothing in the console`, page.problems.length === 0, page.problems.slice(0, 3).join("\n"));
}

try {
  await Promise.all(["A", "B", "C"].map(tryVariant));
} finally {
  await browser.close();
  await stop();
}
process.exit(0);
