/** The UI of the Audio plugin: the page Audio, what makes this browser a microphone and a speaker, the button that other plugins use, and the blocks for flows. */
import { PushToTalkButton } from "@f1/audio-sdk";
import { ObjectTemplate } from "@f1/explorer-sdk";
import { NewNodeTemplate, NodeTemplate } from "@f1/flow-sdk";
import { definePluginUi, defineValueRenderer, fillTemplate, offerTemplate } from "@f1/sdk/vue";
import { audioBrowser, audioSource, globalPushToTalk, serverFolder, sourceFolder, speakerGroup } from "../types/index.ts";
import AudioBlocks from "./AudioBlocks.vue";
import AudioNavigation from "./AudioNavigation.vue";
import AudioSourceControl from "./AudioSourceControl.vue";
import AudioTool from "./AudioTool.vue";
import AudioView from "./AudioView.vue";
import Button from "./PushToTalkButton.vue";
import RouterNode from "./RouterNode.vue";
import ServerFolderControl from "./ServerFolderControl.vue";
import { folderText, sourceText } from "./source-text.ts";
import SourceFolderControl from "./SourceFolderControl.vue";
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
  valueRenderers: [defineValueRenderer(audioSource, { control: AudioSourceControl, text: sourceText }), defineValueRenderer(sourceFolder, { control: SourceFolderControl, text: folderText }), defineValueRenderer(serverFolder, { control: ServerFolderControl })],
  offers: [offerTemplate(PushToTalkButton, Button)],
});
