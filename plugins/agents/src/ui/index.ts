/** The UI of the plugin for agents, which is a part of Admin. It has no view of its own. */
import { AdminPartTemplate } from "@f1/admin-sdk";
import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { agentsType } from "../types/index.ts";
import AgentsPart from "./AgentsPart.vue";

export default definePluginUi({ fills: [fillTemplate(AdminPartTemplate, { type: agentsType, title: "Agents", component: AgentsPart })] });
