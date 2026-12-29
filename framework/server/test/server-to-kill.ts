/** Runs a server in a process of its own, so that a test can kill it. The argument is the data folder. Prints its address. */
import { startServer } from "../src/server.ts";

const plugins = [{ name: "test", title: "Test", serverFile: `${import.meta.dir}/test-plugin.ts` }];
const server = await startServer({ port: 0, plugins, dataFolder: process.argv[2]! });
console.log(server.address);
