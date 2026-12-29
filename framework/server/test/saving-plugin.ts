/** A plugin for the tests, with one object that is saved and one that is not. */
import { connect, defineType } from "@f1/sdk";

const f1 = await connect();
const saved = defineType({ name: `${f1.name}.saved@1` as "lion.saved@1", outputs: { first: { portType: "state", valueType: "number@1" }, process: { portType: "state", valueType: "number@1" } } });
f1.announce("passing", { type: ["passing@1"] });
f1.announce("saved", { type: [saved], persist: true, outputs: { first: { value: 1 }, process: { value: process.pid } } });
