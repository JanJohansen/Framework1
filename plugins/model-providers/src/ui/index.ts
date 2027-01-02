/** The UI of the plugin Model providers. It has no page of its own: the page that uses models, such as Agents, places these parts. */
import { ModelProviderDetails, ModelProviderList } from "@f1/model-providers-sdk";
import { definePluginUi, offerTemplate } from "@f1/sdk/vue";
import ProviderDetails from "./ProviderDetails.vue";
import ProviderList from "./ProviderList.vue";

export default definePluginUi({ offers: [offerTemplate(ModelProviderList, ProviderList), offerTemplate(ModelProviderDetails, ProviderDetails)] });
