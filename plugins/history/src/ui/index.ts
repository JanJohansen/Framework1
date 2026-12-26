/** The UI of the History plugin, where one looks at what has been recorded, and an administrator decides what is. The recording itself is in the core, so it goes on without the plugin. */
import { HistoryLink } from "@f1/history-sdk";
import { definePluginUi, offerTemplate } from "@f1/sdk/vue";
import HistoryNavigation from "./HistoryNavigation.vue";
import HistoryView from "./HistoryView.vue";
import LinkToHistory from "./LinkToHistory.vue";

export default definePluginUi({ navigation: HistoryNavigation, view: HistoryView, offers: [offerTemplate(HistoryLink, LinkToHistory)] });
