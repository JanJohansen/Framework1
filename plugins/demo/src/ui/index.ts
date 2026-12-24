/** How the made-up objects look in the Explorer. Each file shows something else that a plugin can do. */
import { ObjectTemplate } from "@f1/explorer-sdk";
import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { doorbell, heatPump } from "../types/index.ts";
import Doorbell from "./Doorbell.vue";
import HeatPump from "./HeatPump.vue";
import HeatPumpPanel from "./HeatPumpPanel.vue";

export default definePluginUi({
  fills: [
    fillTemplate(ObjectTemplate, { type: heatPump, title: "Heat pump", component: HeatPump }),
    fillTemplate(ObjectTemplate, { type: heatPump, title: "Control panel", component: HeatPumpPanel }),
    fillTemplate(ObjectTemplate, { type: doorbell, title: "Doorbell", component: Doorbell }),
  ],
});
