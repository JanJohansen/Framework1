import { shallowReactive } from "vue";
import type { AppUi } from "@f1/sdk/vue";

/** The name that the parts of an app have where those of a plugin have the name of the plugin. No plugin can have it. */
export const appPlace = "f1-app";

/** What the app has instead of that of F1. `load` fetches it once, and never fails: when it cannot be loaded, `problem` says why, and the page uses what F1 has. */
export interface LoadedAppUi {
  readonly ui: AppUi;
  readonly problem: string | undefined;
  load(): Promise<void>;
}

/** Where the UI of the app is. The server has put it in the head of the page, if there is one. */
const address = document.querySelector<HTMLMetaElement>('meta[name="f1-app-ui"]')?.content;

export const appUi: LoadedAppUi = shallowReactive({
  ui: {} as AppUi,
  problem: document.querySelector<HTMLMetaElement>('meta[name="f1-app-ui-problem"]')?.content,
  async load() {
    if (address === undefined) return;
    try {
      const module: { default?: AppUi } = await import(/* @vite-ignore */ address);
      if (!module.default) throw new Error("The entry point of its UI must export the result of defineAppUi as its default");
      this.ui = module.default;
    } catch (error) {
      console.error("The UI of the app could not be loaded:", error);
      this.problem = `The UI could not be loaded. ${error instanceof Error ? error.message : error}`;
    }
  },
});
