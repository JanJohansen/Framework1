/** The UI of the Audio plugin: the page Audio, what makes this browser a microphone and a speaker, the button that other plugins use, and the blocks for flows. */
import { PushToTalkButton } from "@f1/audio-sdk";
import { ObjectTemplate } from "@f1/explorer-sdk";
import { NewNodeTemplate, NodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, defineValueLook, fillTemplate, offerTemplate } from "@f1/sdk/vue";
import { audioBrowser, audioFileId, globalPushToTalk, speakerGroup } from "../types/index.ts";
import AudioBlocks from "./AudioBlocks.vue";
import AudioFileControl from "./AudioFileControl.vue";
import AudioNavigation from "./AudioNavigation.vue";
import AudioTool from "./AudioTool.vue";
import AudioView from "./AudioView.vue";
import { fileText } from "./file-names.ts";
import Button from "./PushToTalkButton.vue";
import RouterNode from "./RouterNode.vue";
import SpeakerGroupLook from "./SpeakerGroupLook.vue";

export default definePluginUi({
  navigation: AudioNavigation,
  view: AudioView,
  tool: AudioTool,
  fills: [
    fillTemplate(NewNodeTemplate, { type: audioBrowser, title: "Audio", component: AudioBlocks }),
    fillTemplate(NodeTemplate, { type: globalPushToTalk, title: "Push to talk", component: RouterNode }),
    fillTemplate(ObjectTemplate, { type: speakerGroup, title: "Speaker group", component: SpeakerGroupLook }),
  ],
  valueLooks: [defineValueLook(audioFileId, { control: AudioFileControl, text: fileText })],
  offers: [offerTemplate(PushToTalkButton, Button)],
});
