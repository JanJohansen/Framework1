/** How the made-up objects look in the Explorer and in a flow. Each file shows something else that a plugin can do. */
import { ObjectTemplate } from "@f1/explorer-sdk";
import { NodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { bell, tank } from "../types/index.ts";
import Bell from "./Bell.vue";
import Tank from "./Tank.vue";
import TankNode from "./TankNode.vue";
import TankPanel from "./TankPanel.vue";

export default definePluginUi({
  fills: [
    fillTemplate(ObjectTemplate, { type: tank, title: "Tank", component: Tank }),
    fillTemplate(ObjectTemplate, { type: tank, title: "Control panel", component: TankPanel }),
    fillTemplate(ObjectTemplate, { type: bell, title: "Bell", component: Bell }),
    fillTemplate(NodeTemplate, { type: tank, title: "Tank", size: { width: 280, height: 110 }, component: TankNode }),
  ],
});
