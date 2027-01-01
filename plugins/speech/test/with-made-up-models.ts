export { fullCardFile } from "./made-up-runtime.ts";

/** For an app in a browser test: the plugin Speech gets made-up models, and all others stay as they are. */
export const withMadeUpModels = <Plugin extends { name: string; serverFile?: string }>(plugin: Plugin): Plugin => (plugin.name === "speech" ? { ...plugin, serverFile: `${import.meta.dir}/made-up-main.ts` } : plugin);
