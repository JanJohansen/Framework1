/** The UI of the lamps plugin, which shows the lamps of all other plugins by their shared types. It has no plugin server. */
import { definePluginUi } from "@f1/sdk/vue";
import LampsNavigation from "./LampsNavigation.vue";
import LampsView from "./LampsView.vue";

export default definePluginUi({ navigation: LampsNavigation, view: LampsView });
