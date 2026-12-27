/** How the made-up objects look in the Explorer and in a flow. Each file shows something else that a plugin can do. */
import { ObjectTemplate } from "@f1/explorer-sdk";
import { NodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { doorbell, heatPump } from "../types/index.ts";
import Doorbell from "./Doorbell.vue";
import HeatPump from "./HeatPump.vue";
import HeatPumpNode from "./HeatPumpNode.vue";
import HeatPumpPanel from "./HeatPumpPanel.vue";

export default definePluginUi({
  fills: [
    fillTemplate(ObjectTemplate, { type: heatPump, title: "Heat pump", component: HeatPump }),
    fillTemplate(ObjectTemplate, { type: heatPump, title: "Control panel", component: HeatPumpPanel }),
    fillTemplate(ObjectTemplate, { type: doorbell, title: "Doorbell", component: Doorbell }),
    fillTemplate(NodeTemplate, { type: heatPump, title: "Heat pump", size: { width: 280, height: 110 }, component: HeatPumpNode }),
  ],
});
