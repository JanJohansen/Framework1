/** How the made-up objects look in the Explorer and in a flow, and how their strengths are set and written everywhere. Each file shows something else that a plugin can do. */
import { ObjectTemplate } from "@f1/explorer-sdk";
import { NodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, defineValueRenderer, fillTemplate } from "@f1/sdk/vue";
import { bell, strength, tank } from "../types/index.ts";
import Bell from "./Bell.vue";
import StrengthControl from "./StrengthControl.vue";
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
  valueRenderers: [defineValueRenderer(strength, { control: StrengthControl, text: (value) => `${value} of ${strength.valueType.max}` })],
});
