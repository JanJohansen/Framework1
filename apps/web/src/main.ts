import { connect, type Client, type EnterAdministratorCode } from "@f1/sdk";
import { NavigationTemplate, provideF1, provideTemplate, StatusTemplate, ToolTemplate, ViewTemplate } from "@f1/sdk/vue";
import { createApp, type App } from "vue";
import MainPage from "./App.vue";
import { followColours } from "./colours.ts";
import NavigationEntry from "./NavigationEntry.vue";
import PluginView from "./PluginView.vue";
import StatusEntry from "./StatusEntry.vue";
import ToolEntry from "./ToolEntry.vue";
import WaitingScreen from "./WaitingScreen.vue";
import "./style.css";

followColours();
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

/** Only now is anything of a plugin loaded, since the browser has been approved. */
function showPlugins(f1: Client) {
  isWaiting = false;
  const app = createApp(MainPage);
  provideF1(app, f1);
  provideTemplate(app, NavigationTemplate, NavigationEntry);
  provideTemplate(app, ViewTemplate, PluginView);
  provideTemplate(app, StatusTemplate, StatusEntry);
  provideTemplate(app, ToolTemplate, ToolEntry);
  show(app);
}

try {
  const f1 = await connect({ onWaiting: showWaitingScreen });
  showPlugins(f1);
  f1.onConnection((state) => {
    if (state === "connected" && isWaiting) showPlugins(f1);
  });
} catch (error) {
  shown?.unmount();
  const reason = document.createElement("p");
  reason.textContent = `Framework1 cannot be used right now. ${error instanceof Error ? error.message : error}`;
  place.replaceChildren(reason);
}
