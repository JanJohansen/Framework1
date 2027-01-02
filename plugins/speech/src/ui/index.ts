/** The UI of the Speech plugin: the page where voices and snippets are made and the models are installed, what other plugins use to hear and to speak, and the blocks for flows. */
import { ObjectTemplate } from "@f1/explorer-sdk";
import { NewNodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, defineValueRenderer, fillTemplate, offerTemplate } from "@f1/sdk/vue";
import { ReadAloud, TalkButton } from "@f1/speech-sdk";
import { describedModel } from "../types/catalog.ts";
import { hearingModels, speakingModels, textToSpeech, textToSpeechId, voiceId } from "../types/index.ts";
import ModelOrderControl from "./ModelOrderControl.vue";
import ReadAloudButton from "./ReadAloudButton.vue";
import SpeechBlocks from "./SpeechBlocks.vue";
import SpeechNavigation from "./SpeechNavigation.vue";
import SpeechTool from "./SpeechTool.vue";
import SpeechView from "./SpeechView.vue";
import Talk from "./TalkButton.vue";
import TextToSpeechLook from "./TextToSpeechLook.vue";
import TextToSpeechControl from "./TextToSpeechControl.vue";
import VoiceControl from "./VoiceControl.vue";
import { textToSpeechText, voiceText } from "./voice-names.ts";

/** A list of models as text, in its order. */
const modelsText = (models: readonly string[]) => models.map((model) => describedModel(model)?.title ?? model).join(", ") || "None";

export default definePluginUi({
  navigation: SpeechNavigation,
  view: SpeechView,
  tool: SpeechTool,
  fills: [
    fillTemplate(NewNodeTemplate, { type: textToSpeech, title: "Speech", component: SpeechBlocks }),
    fillTemplate(ObjectTemplate, { type: textToSpeech, title: "Text to speech", component: TextToSpeechLook }),
  ],
  valueRenderers: [defineValueRenderer(voiceId, { control: VoiceControl, text: voiceText }), defineValueRenderer(textToSpeechId, { control: TextToSpeechControl, text: textToSpeechText }), ...[speakingModels, hearingModels].map((type) => defineValueRenderer(type, { control: ModelOrderControl, text: modelsText }))],
  offers: [offerTemplate(TalkButton, Talk), offerTemplate(ReadAloud, ReadAloudButton)],
});
