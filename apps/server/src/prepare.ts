/**
 * Where a new version was prepared until 2026-12-29. An F1 from before that runs this path, and does not install packages itself, which must be done
 * before the packages in the new folders find each other. It can be removed together with `main.ts` beside it.
 */
const installing = Bun.spawn([process.execPath, "install", "--frozen-lockfile"], { cwd: import.meta.dir, stdio: ["ignore", "inherit", "inherit"], windowsHide: true });
if ((await installing.exited) !== 0) {
  process.send?.("The packages could not be installed. The window of Framework1 says why");
  process.exit(1);
}
process.argv.splice(2, 0, `${import.meta.dir}/../../home/src/app.ts`);
await import("../../../framework/server/src/prepare.ts");
export {};
