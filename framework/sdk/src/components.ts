import type { NotificationSeverityName } from "@f1/protocol";
import { defineTemplate } from "./templates.ts";

/**
 * Small components of the common look, for what a plain element cannot do. Only the names are here, and the page provides the components, as with the controls, so that a change of the look
 * reaches every plugin at once. See docs/design/look.md#components.
 */

/** The icons of F1, by what they mean. */
export type IconName =
  | "add" | "back" | "bell" | "camera" | "chart" | "check" | "close" | "collapse" | "configure" | "copy" | "dashboard" | "device" | "down" | "download" | "drop" | "expand" | "flow" | "folder" | "forward" | "full-screen" | "group" | "heading" | "history" | "lamp"
  | "leave-full-screen" | "move" | "new-folder" | "page-link" | "pause" | "power" | "redo" | "reload" | "remove" | "rename" | "search" | "shield" | "sound-off" | "sound-on" | "start" | "subtract" | "undo" | "upload" | "warmth" | "warning";

/**
 * One of the icons of F1, such as `<Icon name="rename" />`. It has the colour of the text, and its size follows that of the text. A plugin that needs another drawing gives it in `path`, as lines
 * in a square of 24. It is hidden from a screen reader, so what it means must be said beside it.
 */
export const Icon = defineTemplate<{ name?: IconName; path?: string }>("f1.icon@1");

/**
 * A button with only an icon, for an action that is easy to recognise:
 *
 *     <IconButton icon="remove" label="Remove the reading lamp" title="Remove" is-danger @click="remove" />
 *
 * `label` is what a screen reader reads, and what is seen when the mouse rests on it, unless `title` says it shorter.
 */
export const IconButton = defineTemplate<{ icon: IconName; label: string; title?: string; /** Red under the mouse, for one that removes something. */ isDanger?: boolean; disabled?: boolean; onClick?: () => void }>("f1.icon-button@1");

/**
 * How serious something is: a red triangle for an alarm or what fails, a yellow exclamation mark for a warning or what waits, and a green sign for information. The shapes are different too, for
 * those who do not see the colours. Its size follows the text. With `label`, a screen reader reads it. In the slot `badge` of `NavigationTemplate` it is on the corner of the icon.
 */
export const SeveritySign = defineTemplate<{ severity: NotificationSeverityName | (string & {}); label?: string }>("f1.severity-sign@1");

/**
 * What fails, so that nobody overlooks it: a large red triangle and a red background, with a title and what is wrong. An ordinary `<p role="alert">` gets a smaller triangle and the same
 * background by itself, which is enough for why something that the user has just done was refused.
 */
export const ProblemText = defineTemplate<{ title?: string; /** Several are written below each other. */ text?: string | readonly string[] }, { default: {} }>("f1.problem-text@1");

/**
 * That something is being done, for everything that can take longer than a second: a sign that turns, what is done, such as "Generating", and how long it has taken when it takes a while. With
 * `done` and `all` it has a bar instead, for what can be measured. Show it for as long as it lasts, and say it with one or two words.
 */
export const ProgressText = defineTemplate<{ text: string; done?: number; all?: number }>("f1.progress-text@1");

/**
 * The video of an output with the value type `video@1`, such as `<VideoPicture address="camera/door:outputs.video" label="The front door" />`. It fills the place that it is in, so give that a
 * height or an `aspect-ratio`. It receives only while it is seen, says itself what is wrong, and tries again by itself. See docs/design/video.md.
 */
export const VideoPicture = defineTemplate<{ address: string; /** What is seen, for a screen reader. */ label: string }>("f1.video-picture@1");

/**
 * A value and its unit, as large as the place that it is in allows. The place must have a height of its own, such as one that grows in a column. It measures the text, since a style cannot do that
 * for "false" and "21.5" alike.
 */
export const FittingText = defineTemplate<{ text: string; unit?: string }>("f1.fitting-text@1");
