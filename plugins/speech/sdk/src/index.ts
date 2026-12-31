/** What another plugin uses to hear and to speak on its own page. There are only names here, and the Speech plugin provides what they show. */
import { defineTemplate } from "@f1/sdk/vue";

/** The name of the type of what says texts, with a model, a voice, a style and a language. */
export const textToSpeechType = "speech.text-to-speech@1";

/**
 * A button that is held while one speaks. What was heard comes as text when it is let go of, and is not sent anywhere, so that the user can read it first:
 *
 *     <TalkButton v-if="canTalk" @heard="(heard) => (text = heard)" />
 *
 * It is heard in the language of `textToSpeech`, which is as for `ReadAloud`. `useIsOffered(TalkButton)` tells whether the plugin is there. What goes wrong is shown beside the button.
 */
export const TalkButton = defineTemplate<{ isDisabled?: boolean; textToSpeech?: string; onHeard?: (text: string) => void }>("speech.talk@1");

/** Something that was said in writing, such as the answer of an agent. The ID is another for each. */
export interface Said {
  readonly id: string;
  /** All of it until now. */
  readonly text: string;
  /** False while it is still written. It is then given again with the same ID each time that there is more, and is read aloud meanwhile. */
  readonly isComplete?: boolean;
}

/**
 * A button that turns on and off that what is said is also read aloud in this browser, which is all that the browser remembers. It is said by `textToSpeech`, the
 * ID of an instance of `textToSpeechType`, and without one by the default in the settings of the plugin Speech. Only what is new after it was shown is read. It becomes quiet when it is removed, or gets another `key`:
 *
 *     <ReadAloud v-if="canRead" :said="latest" />
 */
export const ReadAloud = defineTemplate<{ said?: Said; textToSpeech?: string }>("speech.read-aloud@1");
