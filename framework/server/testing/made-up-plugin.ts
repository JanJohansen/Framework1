import type { PluginPackage } from "../src/app.ts";

/** The simplest view that shows something, and has styles and a state of its own. */
export function madeUpView(text: string): string {
  return `<script setup lang="ts">
import { ref } from "vue";
const count = ref<number>(0);
</script>
<template><button class="made-up" @click="count++">${text} {{ count }}</button></template>
<style>.made-up { color: teal; }</style>
`;
}

/**
 * Writes a small plugin with only UI in `folder`, in a folder of its own as if it came from somebody else. `files` has more files, or others
 * than the usual ones, by their names. Calling it again changes the plugin.
 */
export async function writePlugin(folder: string, name: string, files: Readonly<Record<string, string>> = {}): Promise<PluginPackage> {
  const all = {
    "package.json": JSON.stringify({ name: `@acme/${name}` }),
    "f1-plugin.json": JSON.stringify({ name, title: name, version: "1.0.0", f1: 1, ui: "index.ts" }),
    "index.ts": 'import View from "./View.vue";\nexport default { view: View };\n',
    "View.vue": madeUpView("Hello"),
    ...files,
  };
  await Promise.all(Object.entries(all).map(([path, content]) => Bun.write(`${folder}/${name}/${path}`, content)));
  return { name, title: name, uiFile: `${folder}/${name}/index.ts` };
}
