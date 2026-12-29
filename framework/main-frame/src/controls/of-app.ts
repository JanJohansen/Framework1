/**
 * The controls that an app can replace. Everything in the main frame uses them from here, and so do the plugins through their templates, so that a control of the app is seen everywhere.
 */
import { defineComponent, h, ref, type Component } from "vue";
import type { AppControls } from "@f1/sdk/vue";
import { appOfPage } from "../loader/app-of-page.ts";
import { appPlace, appUi } from "../loader/app-ui.ts";
import { inPlaceOf } from "../loader/plugin-fills.ts";
import OurChoice from "./ChoiceControl.vue";
import OurColor from "./ColorControl.vue";
import OurSlider from "./SliderControl.vue";
import OurSwitch from "./SwitchControl.vue";

/** Shows the control of the app if it has one, and otherwise ours, which also comes when that of the app cannot be drawn. The UI of the app is loaded before anything is shown. */
function replaceable(name: keyof AppControls, ours: Component): Component {
  let ofApp: Component | undefined;
  return defineComponent({
    name: `Replaceable(${name})`,
    inheritAttrs: false,
    setup(_properties, { attrs, slots }) {
      const control = appUi.ui.controls?.[name];
      if (control) ofApp ??= inPlaceOf(appPlace, `The ${name} of ${appOfPage.title}`, control);
      const hasFailed = ref(false);
      return () => (ofApp && !hasFailed.value ? h(ofApp, { ...attrs, onFailed: () => (hasFailed.value = true) }, slots) : h(ours, attrs, slots));
    },
  });
}

export const SwitchControl = replaceable("switch", OurSwitch);
export const SliderControl = replaceable("slider", OurSlider);
export const ChoiceControl = replaceable("choice", OurChoice);
export const ColorControl = replaceable("color", OurColor);
