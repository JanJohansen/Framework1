/** The UI of the plugin MCP, which is a part of Admin. It has no view of its own. */
import { AdminPartTemplate } from "@f1/admin-sdk";
import { definePluginUi, fillTemplate } from "@f1/sdk/vue";
import { mcpType } from "../types/index.ts";
import McpPart from "./McpPart.vue";

export default definePluginUi({ fills: [fillTemplate(AdminPartTemplate, { type: mcpType, title: "MCP", component: McpPart })] });
