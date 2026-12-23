/** A plugin for the tests, which only says in which process it runs. */
import { connect } from "@f1/sdk";

const f1 = await connect();
f1.announce("process", { type: ["process@1"], outputs: { id: { value: process.pid } } });
