/** The Vue that the page and all plugins share. The compiler is not in it, since every component has already been compiled. */
export const pageVueFile = Bun.fileURLToPath(import.meta.resolve("vue/dist/vue.runtime.esm-browser.prod.js"));

/** Everything that can be imported from it. */
export async function namesInPageVue(): Promise<Set<string>> {
  return new Set(new Bun.Transpiler({ loader: "js" }).scan(await Bun.file(pageVueFile).text()).exports);
}
