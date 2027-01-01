/**
 * Runs in the process of a plugin on Linux, before the plugin itself. It asks the kernel to end the process when F1 is gone, also when F1 was killed and could not
 * do it, and when the plugin hangs. See https://man7.org/linux/man-pages/man2/PR_SET_PDEATHSIG.2const.html.
 */
import { dlopen } from "bun:ffi";

const setParentDeathSignal = 1;
const kill = 9;
try {
  const { symbols } = dlopen("libc.so.6", { prctl: { args: ["i32", "u64", "u64", "u64", "u64"], returns: "i32" } });
  if (symbols.prctl(setParentDeathSignal, kill, 0, 0, 0) !== 0) throw new Error("the kernel refused it");
} catch (error) {
  console.warn(`This plugin goes on if F1 is killed: ${error instanceof Error ? error.message : error}`);
}
