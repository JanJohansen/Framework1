/** The UI of the Speech plugin: the page where voices and snippets are made and the models are installed, the sound of this browser, and what other plugins use to hear and to speak. */
import { definePluginUi, offerTemplate } from "@f1/sdk/vue";
import { ReadAloud, TalkButton } from "@f1/speech-sdk";
import ReadAloudButton from "./ReadAloudButton.vue";
import SpeechNavigation from "./SpeechNavigation.vue";
import SpeechTool from "./SpeechTool.vue";
import SpeechView from "./SpeechView.vue";
import Talk from "./TalkButton.vue";

export default definePluginUi({
  navigation: SpeechNavigation,
  view: SpeechView,
  tool: SpeechTool,
  offers: [offerTemplate(TalkButton, Talk), offerTemplate(ReadAloud, ReadAloudButton)],
});
