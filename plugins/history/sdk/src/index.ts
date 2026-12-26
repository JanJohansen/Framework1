/** What another plugin uses to lead to the history browser. There are only names here, and the History plugin provides what they show. */
import { defineTemplate } from "@f1/sdk/vue";

/**
 * A button that opens an output in the history browser, where it can be compared with others. `length` is how much time is shown, in milliseconds, and `to` is
 * when it ends, which is now when it is left out:
 *
 *     <HistoryLink v-if="isOffered" object="hue/lamp-3" output="on" />
 *
 * `useIsOffered(HistoryLink)` tells whether the plugin is there.
 */
export const HistoryLink = defineTemplate<{ object: string; output: string; length?: number; to?: number }>("history.link@1");

/**
 * The place in the history browser that shows the last day of an output, for something other than a button that leads there:
 *
 *     openView("history", historyPath("hue/lamp-3", "on"));
 */
export const historyPath = (object: string, output: string) => `browse:show=${`${object}.${output}`.replace(/[%:,=]/g, encodeURIComponent)}`;
