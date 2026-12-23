/** Runs a server in a process of its own, so that a test can kill it. Prints its address. */
import { startServer } from "../src/server.ts";

const plugins = [{ name: "test", title: "Test", program: `${import.meta.dir}/test-plugin.ts` }];
const server = await startServer({ port: 0, plugins });
console.log(server.address);
