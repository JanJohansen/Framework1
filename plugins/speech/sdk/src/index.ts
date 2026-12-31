/** What another plugin uses to hear and to speak on its own page. There are only names here, and the Speech plugin provides what they show. */
import { defineTemplate } from "@f1/sdk/vue";

/**
 * A button that is held while one speaks. What was heard comes as text when it is let go of, and is not sent anywhere, so that the user can read it first:
 *
 *     <TalkButton v-if="canTalk" @heard="(heard) => (text = heard)" />
 *
 * `useIsOffered(TalkButton)` tells whether the plugin is there. What goes wrong is shown beside the button.
 */
export const TalkButton = defineTemplate<{ isDisabled?: boolean; onHeard?: (text: string) => void }>("speech.talk@1");

/** Something that was said in writing, such as the answer of an agent. The ID is another for each. */
export interface Said {
  readonly id: string;
  /** All of it until now. */
  readonly text: string;
  /** False while it is still written. It is then given again with the same ID each time that there is more, and is read aloud meanwhile. */
  readonly isComplete?: boolean;
}

/**
 * A button that turns on and off that what is said is also read aloud in this browser, with the voice that its user has chosen on the page Speech. Only what is new
 * after it was shown is read. It becomes quiet when it is removed, or gets another `key`:
 *
 *     <ReadAloud v-if="canRead" :said="latest" />
 */
export const ReadAloud = defineTemplate<{ said?: Said }>("speech.read-aloud@1");
