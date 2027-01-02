/**
 * The page loader: the program that starts in the browser, which is the same for all apps. It connects to F1, handles the approval of the browser, gives the plugins their controls, and shows the main
 * frame. What it has for the main frame is in `loader`, and the main frame of F1 is in `frame`.
 */
import { connect, F1Error, type Client, type EnterAdministratorCode } from "@f1/sdk";
import * as sdk from "@f1/sdk/vue";
import { createApp, type App } from "vue";
import ConfigurationEditor from "./controls/ConfigurationEditor.vue";
import FilterChips from "./controls/FilterChips.vue";
import FittingText from "./controls/FittingText.vue";
import Icon from "./controls/Icon.vue";
import IconButton from "./controls/IconButton.vue";
import SeveritySign from "./controls/SeveritySign.vue";
import { ChoiceControl, ColorControl, SliderControl, SwitchControl } from "./controls/of-app.ts";
import ProblemText from "./controls/ProblemText.vue";
import ProgressText from "./controls/ProgressText.vue";
import TabsControl from "./controls/TabsControl.vue";
import DrawingArea from "./controls/DrawingArea.vue";
import TreeControl from "./controls/TreeControl.vue";
import ValueControl from "./controls/ValueControl.vue";
import VideoPicture from "./controls/VideoPicture.vue";
import ApprovalPlace from "./loader/ApprovalPlace.vue";
import { appOfPage } from "./loader/app-of-page.ts";
import { appUi } from "./loader/app-ui.ts";
import { describeThisBrowser } from "./loader/describe-browser.ts";
import MainPage from "./loader/MainPage.vue";
import { followTheme } from "./loader/themes.ts";
import "./style.css";

followTheme();
// While the page is being edited, the styles of F1 come later than the themes, which must be the last.
if (import.meta.env.DEV) document.head.append(...document.querySelectorAll('link[href="/themes.css"]'));
const place = document.querySelector("#app")!;
let shown: App | undefined;
let isWaiting = false;

function show(app: App) {
  shown?.unmount();
  shown = app;
  app.mount(place);
}

/** Can also happen later, if F1 comes back and no longer knows this browser, or if an administrator refuses or disables it. */
function showWaitingScreen(code: string, enterAdministratorCode: EnterAdministratorCode, isDisabled: boolean, isRefused: boolean) {
  isWaiting = true;
  show(createApp(ApprovalPlace, { code, enterAdministratorCode, isDisabled, isRefused }));
}

/** Only now is anything of a plugin loaded, since the browser has been approved. */
function showPlugins(f1: Client) {
  isWaiting = false;
  const app = createApp(MainPage);
  sdk.provideF1(app, f1);
  sdk.provideTemplate(app, sdk.SwitchControl, SwitchControl);
  sdk.provideTemplate(app, sdk.SliderControl, SliderControl);
  sdk.provideTemplate(app, sdk.ChoiceControl, ChoiceControl);
  sdk.provideTemplate(app, sdk.ColorControl, ColorControl);
  sdk.provideTemplate(app, sdk.TabsControl, TabsControl);
  sdk.provideTemplate(app, sdk.FilterChips, FilterChips);
  sdk.provideTemplate(app, sdk.TreeControl, TreeControl);
  sdk.provideTemplate(app, sdk.DrawingArea, DrawingArea);
  sdk.provideTemplate(app, sdk.ValueControl, ValueControl);
  sdk.provideTemplate(app, sdk.ConfigurationEditor, ConfigurationEditor);
  sdk.provideTemplate(app, sdk.Icon, Icon);
  sdk.provideTemplate(app, sdk.IconButton, IconButton);
  sdk.provideTemplate(app, sdk.SeveritySign, SeveritySign);
  sdk.provideTemplate(app, sdk.ProblemText, ProblemText);
  sdk.provideTemplate(app, sdk.ProgressText, ProgressText);
  sdk.provideTemplate(app, sdk.FittingText, FittingText);
  sdk.provideTemplate(app, sdk.VideoPicture, VideoPicture);
  show(app);
}

/** In milliseconds. */
const pauseBetweenAttempts = 2000;

/** Connects, and shows the page or why it cannot be shown. */
async function start() {
  try {
    const f1 = await connect({ description: await describeThisBrowser(), onWaiting: showWaitingScreen });
    // Kept for as long as the page is open, so that every plugin knows the app as soon as it asks.
    await f1.subscribe("f1/app").ready;
    showPlugins(f1);
    f1.onConnection((state) => {
      if (state === "connected" && isWaiting) showPlugins(f1);
    });
  } catch (error) {
    shown?.unmount();
    shown = undefined;
    // Once it has been let in, the SDK connects again by itself. Until then, the page has to, such as when F1 is restarted while a browser waits.
    const canTryAgain = error instanceof F1Error && error.code === "offline";
    const reason = document.createElement("p");
    reason.textContent = `${appOfPage.title} cannot be used right now. ${error instanceof Error ? error.message : error}${canTryAgain ? ". Trying again." : ""}`;
    place.replaceChildren(reason);
    if (canTryAgain) setTimeout(start, pauseBetweenAttempts);
  }
}

await appUi.load();
await start();
