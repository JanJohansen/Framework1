import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { startOnOwnDesktop } from "../src/own-desktop.ts";

let folder: string;
beforeEach(async () => void (folder = await mkdtemp(`${tmpdir()}/f1-own-desktop-`)));
afterEach(() => rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 }));

/** Writes the name of the desktop that the program and one that it starts are on, as Edge starts others. */
const program = `
import { dlopen, ptr } from "bun:ffi";
const { symbols: kernel } = dlopen("kernel32.dll", { GetCurrentThreadId: { args: [], returns: "u32" } });
const { symbols: user } = dlopen("user32.dll", { GetThreadDesktop: { args: ["u32"], returns: "u64" }, GetUserObjectInformationW: { args: ["u64", "i32", "ptr", "u32", "ptr"], returns: "i32" } });
const name = new Uint8Array(512);
user.GetUserObjectInformationW(user.GetThreadDesktop(kernel.GetCurrentThreadId()), 2, ptr(name), 512, ptr(new Uint32Array(1)));
const [, file, isInner] = process.argv.slice(1);
const text = new TextDecoder("utf-16le").decode(name).split("\\0")[0];
if (isInner) console.log(text);
else {
  const inner = Bun.spawnSync([process.execPath, import.meta.path, file, "inner"]).stdout.toString().trim();
  await Bun.write(file + ".part", JSON.stringify([text, inner]));
  (await import("node:fs")).renameSync(file + ".part", file);
}
`;

test.skipIf(process.platform !== "win32")("a program and what it starts are on a desktop that nobody sees", async () => {
  await Bun.write(`${folder}/with space.ts`, program);
  const file = `${folder}/desktops.json`;
  startOnOwnDesktop([process.execPath, `${folder}/with space.ts`, file]);
  // One object of Bun.file would remember that the file was not there.
  while (!existsSync(file)) await Bun.sleep(5);
  expect(await Bun.file(file).json()).toEqual(["f1-tests", "f1-tests"]);
});

test.skipIf(process.platform !== "win32")("a program that is not there is told about", () => {
  expect(() => startOnOwnDesktop([`${folder}/nothing.exe`])).toThrow("could not be started");
});
