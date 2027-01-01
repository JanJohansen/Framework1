# 19: The state of the model at text to speech

**What to build:** a text to speech says whether its model is loaded. The owner missed it, 2027-01-01, and asked whether the model should also be loaded from there.

**Blocked by:** The design, which is to be agreed

Today only the model has a state, such as `speech/voxcpm`, and the calls `load` and `unload`. A text to speech loads its model by itself when it is used. Its output `isSpeaking` is true while the model is loaded, although nothing is heard yet.

Suggested by the assistant:

- [ ] `speech.text-to-speech@1` and `speech.speech-to-text@1` have the output `modelState`, with the values of `speech.model@1`: not installed, installing, not loaded, loading, ready. It follows when another model is chosen. The state belongs to the model, and the plugin passes each change of it on, without a state of its own
- [ ] Both have the call `loadModel`, so that a flow or a button can load the model before it is needed. It is still loaded by itself on first use, and unloaded after the time in the settings
- [ ] When the model is on another computer, its real state is shown. Today that computer only tells which models can be used, and the state is "On another computer"
- [ ] The state and the button are seen in the flow editor, in the Explorer and on the page Speech
