/** The UI of the admin plugin, where an administrator decides which clients and plugins may run. It has no plugin server. */
import { definePluginUi } from "@f1/sdk/vue";
import AdminNavigation from "./AdminNavigation.vue";
import AdminStatus from "./AdminStatus.vue";
import AdminView from "./AdminView.vue";

export default definePluginUi({ navigation: AdminNavigation, view: AdminView, status: AdminStatus, isAtBottom: true });
