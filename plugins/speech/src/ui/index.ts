/** The UI of the Speech plugin: the page where voices and snippets are made and the models are installed, the sound of this browser, what other plugins use to hear and to speak, and the blocks for flows. */
import { ObjectTemplate } from "@f1/explorer-sdk";
import { NewNodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, defineValueLook, fillTemplate, offerTemplate } from "@f1/sdk/vue";
import { ReadAloud, TalkButton } from "@f1/speech-sdk";
import { speaker, voiceId } from "../types/index.ts";
import ReadAloudButton from "./ReadAloudButton.vue";
import SpeakerLook from "./SpeakerLook.vue";
import SpeechBlocks from "./SpeechBlocks.vue";
import SpeechNavigation from "./SpeechNavigation.vue";
import SpeechTool from "./SpeechTool.vue";
import SpeechView from "./SpeechView.vue";
import Talk from "./TalkButton.vue";
import VoiceControl from "./VoiceControl.vue";
import { voiceText } from "./voice-names.ts";

export default definePluginUi({
  navigation: SpeechNavigation,
  view: SpeechView,
  tool: SpeechTool,
  fills: [
    fillTemplate(NewNodeTemplate, { type: speaker, title: "Speech", component: SpeechBlocks }),
    fillTemplate(ObjectTemplate, { type: speaker, title: "Text to speech", component: SpeakerLook }),
  ],
  valueLooks: [defineValueLook(voiceId, { control: VoiceControl, text: voiceText })],
  offers: [offerTemplate(TalkButton, Talk), offerTemplate(ReadAloud, ReadAloudButton)],
});
