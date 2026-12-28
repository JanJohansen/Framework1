/**
 * Runs before every test file, as `bunfig.toml` says. A test waits for something to happen, and not for a specific time, so the only purpose of the time
 * limit is to end a test that would never finish. It must therefore be far longer than any test needs, also on a busy computer.
 */
import { setDefaultTimeout } from "bun:test";

setDefaultTimeout(120_000);
