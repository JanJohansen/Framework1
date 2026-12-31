# 03: The names of the speech types

**What to build:** `speech.speaker@1` is `speech.text-to-speech@1`, and `speech.listener@1` is `speech.speech-to-text@1`, with all that has been saved.

**Blocked by:** None. Best released together with 02, so that each app migrates once

- [x] Saved instances get the new type when the plugin starts, with the same ID, name, model, voice, style and language
- [x] Flows and dashboards with them work as before, and it is tested with saved data from before
- [x] Nothing else in F1 has the old names, and the glossary and the [design of speech](../../../docs/design/speech.md) have the new ones
