/** The UI of the Explorer, where a developer or an administrator finds everything that exists in F1, and how it is connected. It has no plugin server. */
import { definePluginUi } from "@f1/sdk/vue";
import ExplorerNavigation from "./ExplorerNavigation.vue";
import ExplorerTool from "./ExplorerTool.vue";
import ExplorerView from "./ExplorerView.vue";

export default definePluginUi({ navigation: ExplorerNavigation, view: ExplorerView, tool: ExplorerTool, isAtBottom: true });
