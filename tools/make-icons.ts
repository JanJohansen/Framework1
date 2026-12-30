/**
 * Makes the PNG files of the icon of an app from its `icon.svg`, since Android wants them. Run `bun tools/make-icons.ts apps/home/icons` when the drawing has changed.
 * Those "to cut" fill the whole square, with the drawing small enough that a device can cut it to a circle.
 */
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startBrowser } from "../framework/browser-test/src/index.ts";
import { useTestFolder } from "./test-folder.ts";

const folder = process.argv[2];
if (folder === undefined) throw new Error("Say which folder has the icon, such as apps/home/icons");
const drawing = await Bun.file(`${folder}/icon.svg`).text();
const toCut = drawing.replace(' rx="112"', "").replace("translate(0 32)", "translate(256 256) scale(0.9) translate(-256 -224)");

useTestFolder();
const browser = await startBrowser(await mkdtemp(`${tmpdir()}/f1-icons-`));
try {
  const page = await browser.openPage("about:blank");
  for (const [name, source] of [["icon", drawing], ["icon-to-cut", toCut]] as const) {
    for (const size of [192, 512]) {
      // A picture of the page would have no transparent corners.
      const content: string = await page.evaluate(`(async () => {
        const picture = new Image();
        picture.src = ${JSON.stringify(`data:image/svg+xml;base64,${btoa(source)}`)};
        await picture.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = ${size};
        canvas.getContext("2d").drawImage(picture, 0, 0, ${size}, ${size});
        return canvas.toDataURL("image/png").split(",")[1];
      })()`);
      await Bun.write(`${folder}/${name}-${size}.png`, Buffer.from(content, "base64"));
    }
  }
} finally {
  await browser.close();
}
