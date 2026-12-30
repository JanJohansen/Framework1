/** Runs the tests, or those in the files that are given, as `bun test` does. It leaves room for others on the computer, and removes the files of the tests afterwards. */
import { leaveRoom } from "./leave-room.ts";
import { noteSlowMoments } from "./slow-moments.ts";
import { useTestFolder } from "./test-folder.ts";

/** In milliseconds. Only ends a test that hangs. */
const testLimit = 120_000;

noteSlowMoments();
leaveRoom();
useTestFolder();
const running = Bun.spawn([process.execPath, "test", "--timeout", String(testLimit), ...process.argv.slice(2)], { env: process.env, stdio: ["inherit", "inherit", "inherit"] });
process.exit(await running.exited);
