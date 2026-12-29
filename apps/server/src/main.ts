/**
 * Where F1 was started from until 2026-12-29. An F1 from before that starts itself again from this path when it gets a new version from the page,
 * so this leads it to where the program is now. It can be removed when no home runs such an old version.
 */
process.argv.splice(2, 0, `${import.meta.dir}/../../home/src/app.ts`);
await import("../../../framework/server/src/main.ts");
export {};
