/** A plugin for the tests, which crashes or hangs when it is told to. It says in which process it runs. */
import { connect } from "@f1/sdk";

const f1 = await connect();
f1.announce("process", { type: ["process@1"], outputs: { id: { value: process.pid } } });
f1.subscribe("browser-1/orders:outputs.order").onEvent(({ data }) => {
  if (data === "crash") process.exit(3);
  if (data === "hang") while (true);
  if (data === "stop complaining") f1.plugin.patch({ outputs: { error: { value: [] } } });
  if (data === "complain") f1.plugin.patch({ outputs: { error: { value: ["No answer from 10.0.0.5"] } } });
});
