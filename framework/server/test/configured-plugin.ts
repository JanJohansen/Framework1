/** A plugin for the tests that can have several instances. Each has one object with a configuration, which it shows. */
import { connect, defineType, pluginConfiguration } from "@f1/sdk";

const f1 = await connect();
// All instances of the lion have the types of the lion.
const plugin = f1.name.split("-")[0]!;
const den = defineType({
  name: `${plugin}.den@1` as "lion.den@1",
  description: `Sent by ${f1.name}`,
  config: { size: { valueType: "number@1", default: 1 } },
  outputs: { size: { portType: "state", valueType: "number@1" }, process: { portType: "state", valueType: "number@1" } },
});
const shown: { patch(changes: { outputs: { size: { value: number } } }): void } = f1.announce("den", {
  type: [den, pluginConfiguration],
  persist: true,
  outputs: { process: { value: process.pid } },
  onConfig: ({ size }): void => shown.patch({ outputs: { size: { value: size } } }),
});
