# Speech design

How F1 hears and speaks: the plugin `speech`, its models, its voices and its nodes in flows. The owner asked for it and decided the main lines 2026-12-31, and left the details to the assistant. It is for both Home 1 and Agents 1. The facts are in the [research](../research/speech-models.md), and what carries the sound is [streams](protocol.md#streams).

## Decided by the owner

2026-12-31:

- **One plugin for all apps,** with VoxCPM, OmniVoice and Pocket TTS for speaking, Parakeet for hearing, and DPDFNet for removing noise from a recording before a voice is cloned.
- **The plugin starts Python servers** that run the models.
- **One speech server on the owner's PC,** which has the graphics card. The plugin in one app runs the models and keeps the voices, and that of another app uses it over the home network, with an address and a key.
- **English and Danish** must work.
- **A page makes voices that can be reused,** with snippets of text that can be saved.
- **Nodes in flows** turn speech into text and text into speech.
- **Browsers are the first microphones and speakers,** and listen only while a button is held. Speakers in Home Assistant and listening without a button come later, and so do video streams, such as those of the Reolink cameras.
- **The packages and models** may be installed, OmniVoice included. Its model is licensed for non-commercial use only.

## The models

| Model | Does | Runs on | Languages | Licence of the model |
| --- | --- | --- | --- | --- |
| Parakeet v3 | Speech to text | Processor | 25, with English and Danish | CC-BY 4.0 |
| Parakeet v2 | Speech to text | Processor | English | CC-BY 4.0 |
| Edda v0.2 | Speech to text | Graphics card | Danish | Apache 2.0 |
| VoxCPM2 | Text to speech, with a description of how it is said | Graphics card | 30, with English and Danish | Apache 2.0 |
| OmniVoice | Text to speech, with marks such as `[laughter]` | Graphics card | More than 600, with English and Danish | CC-BY-NC, not for commercial use |
| Pocket TTS | Text to speech | Processor | English | CC-BY 4.0 |
| DPDFNet | Removes noise | Processor | Any | Apache 2.0 |

- **Each model is an object,** such as `speech/voxcpm`, of the type `speech.model@1`. It says whether it is installed, loading, ready or has failed, and has the calls `install`, `load` and `unload`.
- **Nothing is installed by itself.** A developer presses Install, and sees the size and the licence first.
- **The language decides which model hears,** when none is chosen: the first in the [list](#when-a-model-cannot-be-used) that knows the language. That is Edda for Danish, if it is installed, and otherwise Parakeet. English is by far the most important, so a model for another language never hears it by itself. The button for talking uses the language that answers are read aloud in, and a new voice uses its own.
- **A model is loaded when it is first used,** and is unloaded when nobody has used it for a while, since the graphics card also has the models of the agents. How long is a setting. VoxCPM2 takes 7 GB of the card and OmniVoice 4 GB, so they do not fit beside a model of 20 GB for agents. When there is too little room, [the next model in the list](#when-a-model-cannot-be-used) is used.

### When a model cannot be used

The owner decided it 2027-01-01, after VoxCPM2 needed 7.5 GB and 3.2 GB were free.

- **The settings have two ordered lists,** `speakingModels` and `hearingModels` of `speech/settings`. The defaults are VoxCPM2, OmniVoice and Pocket TTS, and Edda, Parakeet v3 and Parakeet v2. Pocket TTS is last, since it needs no graphics card. No model for Danish speech runs without one yet.
- **The chosen model is tried first,** and then those of the list that are installed and know the language, until one works. Without a chosen model, the list decides alone. A model that is not in the list is only used where it is chosen.
- **The next model is tried for any failure before the first sound,** such as a model that is not installed, cannot be loaded, or runs out of memory. After the first sound, the failure is shown as before. A language that the chosen model does not know is an error.
- **The chosen model is tried again each time,** so it is used as soon as there is room. An answer that is read aloud in parts can therefore change its voice.
- **The voice stays** when one is chosen, and the style is left out by a model that does not follow one. Without a voice, the next model uses its own.
- **`usedModel` and `fallbackReason`** of a text to speech, a speech to text and a snippet say which model was used the last time, and why it was not the chosen one. `fallbackReason` is empty when it was. It is no `error`, since the text was said. The page shows the same where something is played, read aloud or written.
- **When all of them fail,** `error` has the reason of each.
- **The lists of the F1 that has the object count,** also when the models are on another computer. Programs that use the [interface of OpenAI](speech-interface.md) get the model that they ask for, or an error.
- **The code is `choosing.ts`** of the plugin server. Nodes and the page use models only through it.

## The Python servers

- **The plugin starts one for each environment,** and not one for each model: `processor` has Parakeet, Pocket TTS and DPDFNet, `voxcpm` has VoxCPM2, and `omnivoice` has OmniVoice and Edda. The last two need different versions of PyTorch.
- **They are talked to through their standard input and output,** and open no port. A server ends when the plugin does, since its input then ends.
- **`uv` installs Python and the packages,** in the folder of the plugin. The versions are fixed in the plugin, and each model that is downloaded has a checksum or a commit. `uv` must be on the computer already, and is not in the Docker image, so Home 1 on the home server uses the models of another computer.
- **Each version of a model is a model of its own,** which is installed, compared and chosen by itself, as the owner wanted 2026-12-31.
- **Pocket TTS has its 100 million parameters in 8 bits.** The owner compared it with the version with 32 bits, which sounded no better and was slower, so that one is removed. What was saved with it uses the other, and its files are deleted when the plugin starts.
- **Models are installed one at a time,** since several share their packages. All of them take about 23 GB on the disk.
- **VoxCPM2 is loaded once as a part of its installation,** since it is compiled the first time, which takes over 3 minutes. It is kept, and takes half a minute from then on.
- **What is sent is a line of JSON,** followed by as many bytes as it says in `bytes`. Requests have a number, and an answer can come in several pieces, such as sound while it is made.

### Adding a model

The owner is going to try many more, for speaking and for hearing, so this is little work:

1. **What people see** goes in `src/types/catalog.ts`: title, task, languages, size and licence. The model is then an object, on the page, and among the choices everywhere.
2. **How it is installed** goes in `environments.ts` of the plugin server: which environment it runs in, its engine, and where its files come from, with a checksum or a commit.
3. **How it is run** is Python, and is only needed for an engine that is not there yet. One that sherpa-onnx has is a function in `on_processor.py`. Another gets a file with the class `Models`, and an environment with its packages.

Then it is tried on the real computer, and what was measured goes in the [research](../research/speech-models.md).

## Voices

A voice is an object, such as `speech/voice/anna`, of the type `speech.voice@1`, and works with every model that can clone.

- **It consists of** a cleaned recording of 3 to 30 seconds, the exact text that is said in it, the language, and a name.
- **It is made on the page Speech:** the user records or chooses a file, the noise is removed, Parakeet writes the text, and the user corrects it, listens and saves.
- **Both recordings are kept,** the original and the cleaned one, so that the cleaning can be undone.
- **The volume can be normalized,** whichever of the two is used, as the owner asked for 2026-12-31. All of the recording gets the same gain, so that speech is at -20 dB of full scale without its pauses, and no sample is above -1 dB. It is a setting of the voice, which is on for a new one, and can be turned on and off later.
- **Speech is recognised from the original,** since the noise removal can change a word. This was seen in the trial.
- **Snippets are saved texts** with the model, the voice and the style that suit them, such as "The washing machine is done", said cheerfully. One is played with a click, and a flow can say it.
- **A recording has an ID before it is sent.** The page asks `speech/studio` for one, and sends the sound on a stream with the ID in its format. What is to be heard goes the other way in the same manner. A recording that is not saved is forgotten after an hour.
- **Developers and administrators** make, change and remove voices and snippets. The page says that a voice of somebody else needs their permission.
- **The recordings are files in the folder of the plugin,** which are not in the [backup](backup.md#files-of-plugins). They are never in the repo.

## The first sound

It is to come as soon as possible, as the owner decided 2026-12-31.

- **The sound is sent while it is made** when the model can do that, as VoxCPM2 and Pocket TTS can.
- **A text is divided for OmniVoice,** which gives all of the sound at once: the first sentence, then up to 300 characters, then 900, and then 2,000 at a time. A part has only whole sentences, and one that is shorter than 40 characters is said together with what is next to it.
- **An answer that is read aloud** is divided in the same way for all models, since it is read while it is written.
- **The next part is made while the one before it is heard.**
- **A text is only divided when the voice stays the same:** when one has been chosen, or the model has its own.

## In flows

What is used in a flow is an object, and a flow only refers to it, as it does to a lamp. It is made in the flow editor, where "Text to speech" and "Speech to text" are under Blocks, in Audio, as the owner wanted it, 2026-12-31. The plugin adds them with [`NewNodeTemplate`](node-ui.md#blocks-from-other-plugins). They can be made on the page Speech too.

- **The model and the voice are chosen from lists beside the flow,** and in the Explorer, with a look of the plugin. Everywhere else, the voice is a list with names too, since its ID has a [value type with a control of its own](framework-and-apps.md#controls-for-value-types), `speech.voice-id@1`.
- **An object stays when its node is removed,** since another flow can use it. It is removed on the page Speech.

| Object | Inputs and calls | Outputs |
| --- | --- | --- |
| **Speech to text,** `speech.speech-to-text@1` | `audio`, a stream, the input `model` and the call `loadModel` | `heard`, an event with the text, `isListening`, `modelState`, `usedModel` and `fallbackReason` |
| **Text to speech,** `speech.text-to-speech@1` | `say` with a text, `stop`, `loadModel`, and the inputs `voice`, `model`, `style` and `language` | `audio`, a stream, `isSpeaking`, `modelState`, `usedModel`, `fallbackReason`, and the event `finished` |

- **What is said while something else is being said** waits for its turn.
- **`modelState` is the state of the chosen model:** `not-installed`, `installing`, `installed`, which is shown as "Not loaded", `loading` or `ready`, which is shown as "Loaded". The model has the state, and the plugin passes each change on. When the model is on another computer, it is the state there, and is empty when that computer has an F1 from before 2027-01-01.
- **`loadModel` loads the model before it is needed,** such as from a flow. It is otherwise loaded when it is first used, and is unloaded after the time in the settings in both cases. `isSpeaking` is true while it is loaded. Why it failed is in `error`.

### Browsers

The microphone and the speaker of a browser belong to the plugin [`audio`](talking.md), as `audio.browser@1`. Speech works without a browser when `audio` is disabled, but its buttons cannot record or play, and say so.

- **Every browser is there by itself** while its page is open, and nobody turns anything on, as the owner decided 2026-12-31.
- **F1 does not ask before it uses the speaker or the microphone.** The browser itself asks for the microphone, the first time that the button is held. It also keeps a page silent until its user has clicked somewhere on it.
- **The button for talking is at the top of the page only while something receives the microphone,** such as a flow that is linked to it.

- **One tab of a browser has the sound,** the first one, until it is closed. All tabs are the same client, and F1 closes the connection of one when another [announces something](protocol.md#several-connections-with-one-name). The others say where the sound is.
- **A browser saves only whether answers are read aloud.** How they sound is a [text-to-speech instance](talking.md#text-to-speech-is-independent-of-browsers).

## In other plugins

`@f1/speech-sdk` has two templates, so that another plugin can hear and speak without knowing this one. The view of an agent uses both.

| Template | What it is |
| --- | --- |
| `TalkButton` | A button that is held while one speaks, and that glows with the volume of the microphone. The text comes when it is let go of, and the plugin puts it where the user can read it before it is sent |
| `ReadAloud` | A switch for whether what is said is read aloud in this browser, as an announcement. `textToSpeech` is the ID of the instance that says how it sounds. Code and the addresses of links are left out |

## Sharing

F1 serves and uses the [interface of OpenAI](speech-interface.md) for this.

- **The settings are configuration** of `speech/settings`, and are on the tab Models too: the two lists of models, after how long a model is unloaded, the address of the other computer, the port for others, which is 4310, and the key. With an address, this one uses the other.
- **The plugin that runs the models listens on a port of its own,** only when a key has been set. The key can be any text, as the owner decided 2026-12-31, and is secret. A short one can be guessed by somebody in the home network.
- **What is sent between them is not encrypted,** so it is only for a network that one trusts, and the port must not be forwarded from the internet.
- **The voices belong to the one that runs the models,** and the other shows copies of them, which it cannot change.
- **When it cannot be reached,** the other says so and why, such as that nothing answers on the port, and uses the models that it has installed itself, if any.
