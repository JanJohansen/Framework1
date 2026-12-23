/** The UI of the lamps plugin, which shows the lamps of all other plugins by their shared types. It has no plugin server. */
import { definePluginUi } from "@f1/sdk/vue";
import LampsView from "./LampsView.vue";

export default definePluginUi({ view: LampsView });
