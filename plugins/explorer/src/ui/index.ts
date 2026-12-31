/** The UI of the Explorer, where a developer or an administrator finds everything that exists in F1, and how it is connected. It has no plugin server. */
import { ObjectProperties } from "@f1/explorer-sdk";
import { definePluginUi, offerTemplate } from "@f1/sdk/vue";
import ExplorerNavigation from "./ExplorerNavigation.vue";
import ExplorerTool from "./ExplorerTool.vue";
import ExplorerView from "./ExplorerView.vue";
import Properties from "./ObjectProperties.vue";

export default definePluginUi({ navigation: ExplorerNavigation, view: ExplorerView, tool: ExplorerTool, isAtBottom: true, isForAdministrators: true, offers: [offerTemplate(ObjectProperties, Properties)] });
