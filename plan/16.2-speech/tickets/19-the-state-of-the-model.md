# 19: The state of the model at text to speech

**What to build:** a text to speech says whether its model is loaded. The owner missed it, 2027-01-01, and asked whether the model should also be loaded from there.

**Blocked by:** None. The owner agreed to the design 2027-01-01

Before, only the model had a state, such as `speech/voxcpm`, and the calls `load` and `unload`. A text to speech loaded its model by itself when it was used. Its output `isSpeaking` is true while the model is loaded, although nothing is heard yet.

- [x] `speech.text-to-speech@1` and `speech.speech-to-text@1` have the output `modelState`, with the values of `speech.model@1`: not installed, installing, not loaded, loading, loaded. It follows when another model is chosen. The state belongs to the model, and the plugin passes each change of it on, without a state of its own
- [x] Both have the call `loadModel`, so that a flow or a button can load the model before it is needed. It is still loaded by itself on first use, and unloaded after the time in the settings
- [x] When the model is on another computer, its real state is shown. A computer with an older F1 does not tell it, and the output is then empty
- [x] The state and the button are seen in the flow editor, in the Explorer and on the page Speech
- [x] A new node for text to speech in a flow shows the output from the start. At one that is there already, it is among the ports that can be shown
