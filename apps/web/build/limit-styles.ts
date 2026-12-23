import type { Plugin } from "vite";

const styleFile = /\.(css|less|sass|scss|styl|stylus|pcss|postcss|sss)($|\?)/;
/** The file is then wanted as it is, and not as styles. */
const asItIs = /[?&](raw|url)\b/;

/**
 * Keeps styles inside the places on the page that a plugin fills, both when a UI is compiled and while Vite serves it. The page marks these
 * places with `data-plugin`, and what belongs to the frame itself inside them with `data-frame`. An element with both is a part of the
 * frame with something of the plugin in it. `pluginOf` is given the path of
 * each file with styles, and returns the name of the plugin, `"any"` for something that several plugins may share, or `undefined`
 * for what is not limited.
 */
export function limitStyles(pluginOf: (path: string) => string | undefined): Plugin {
  return {
    name: "f1-limit-styles",
    // Vite has made ordinary CSS of it before this, and puts it in JavaScript or in a file after it.
    transform(code, id) {
      if (!styleFile.test(id) || asItIs.test(id)) return;
      const plugin = pluginOf(id.split("?")[0]!);
      if (plugin === undefined) return;
      const places = plugin === "any" ? "[data-plugin]" : `[data-plugin=${JSON.stringify(plugin)}]`;
      // Without `:scope` in it, a selector finds only what is inside the place, and not the place itself.
      return { code: `@scope (${places}) to ([data-frame]) {\n${code}\n}\n`, map: null };
    },
  };
}
