import { connect, type EnterAdministratorCode } from "@f1/sdk";
import { provideF1 } from "@f1/sdk/vue";
import { createApp, type App } from "vue";
import LampList from "./LampList.vue";
import WaitingScreen from "./WaitingScreen.vue";
import "./style.css";

const place = document.querySelector("#app")!;
let waitingScreen: App | undefined;

function showWaitingScreen(code: string, enterAdministratorCode: EnterAdministratorCode) {
  waitingScreen = createApp(WaitingScreen, { code, enterAdministratorCode });
  waitingScreen.mount(place);
}

try {
  const f1 = await connect({ onWaiting: showWaitingScreen });
  waitingScreen?.unmount();
  const app = createApp(LampList);
  provideF1(app, f1);
  app.mount(place);
} catch (error) {
  waitingScreen?.unmount();
  const reason = document.createElement("p");
  reason.textContent = `Framework1 cannot be used right now. ${error instanceof Error ? error.message : error}`;
  place.replaceChildren(reason);
}
