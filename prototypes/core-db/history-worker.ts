// PROTOTYPE. Saves history on its own thread.
import { openHistory, saveHistory } from "./history";
declare const self: Worker;
const history = openHistory(process.env.HISTORY_FILE!);
self.onmessage = (event: MessageEvent<Float64Array>) => {
  const start = performance.now();
  saveHistory(history, event.data);
  postMessage(performance.now() - start);
};
postMessage("ready");
