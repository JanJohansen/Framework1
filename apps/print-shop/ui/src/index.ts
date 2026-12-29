import { defineAppUi } from "@f1/sdk/vue";
import PrintShopLogo from "./PrintShopLogo.vue";
import PrintShopSwitch from "./PrintShopSwitch.vue";

export default defineAppUi({ logo: PrintShopLogo, controls: { switch: PrintShopSwitch } });
