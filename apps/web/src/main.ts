import { connect, type Client, type EnterAdministratorCode } from "@f1/sdk";
import { provideF1 } from "@f1/sdk/vue";
import { createApp, type App } from "vue";
import LampList from "./LampList.vue";
import WaitingScreen from "./WaitingScreen.vue";
import "./style.css";

const place = document.querySelector("#app")!;
let shown: App | undefined;
let isWaiting = false;

function show(app: App) {
  shown?.unmount();
  shown = app;
  app.mount(place);
}

/** Can also happen later, if F1 comes back and no longer knows this browser, or if an administrator disables it. */
function showWaitingScreen(code: string, enterAdministratorCode: EnterAdministratorCode, isDisabled: boolean) {
  isWaiting = true;
  show(createApp(WaitingScreen, { code, enterAdministratorCode, isDisabled }));
}

function showLamps(f1: Client) {
  isWaiting = false;
  const app = createApp(LampList);
  provideF1(app, f1);
  show(app);
}

try {
  const f1 = await connect({ onWaiting: showWaitingScreen });
  showLamps(f1);
  f1.onConnection((state) => {
    if (state === "connected" && isWaiting) showLamps(f1);
  });
} catch (error) {
  shown?.unmount();
  const reason = document.createElement("p");
  reason.textContent = `Framework1 cannot be used right now. ${error instanceof Error ? error.message : error}`;
  place.replaceChildren(reason);
}
