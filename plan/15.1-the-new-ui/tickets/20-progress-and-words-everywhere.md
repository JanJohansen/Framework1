# 20: Progress and words everywhere

**What to build:** all pages of F1 follow the rule for progress and the guidelines for words, as speech and the view of an agent do since [ticket 19](19-progress-tabs-and-words.md).

**Blocked by:** None. The [guidelines](../../../docs/design/ui-texts.md) were agreed 2026-12-31

- [x] Each place that waits for something is gone through, and has a progress indicator when it can take longer than 1 second
- [x] The texts "Loading …" are the component that all use
- [x] The words of all pages follow the guidelines
- [x] The texts on all pages use the [technical terms](../../../AGENTS.md#language), also names and descriptions of types, ports and calls. The owner, 2026-12-31: the language is confusing, and everything is to be treated as technical documentation
- [x] The `_Avoid_` lines of the glossary are reviewed with the owner, since some forbid the established term, such as "TTS" and "STT"
- [x] The button "Hold to talk" says "Push to talk", as the owner decided 2026-12-31

**Decided by the owner, 2027-01-01:**

- These glossary terms change, since the established term was forbidden: description file becomes **manifest**, recording policy becomes **retention policy**, earlier history becomes **backfill**, and withdraw becomes **revoke**. "TTS" and "STT" are allowed, as abbreviations of text to speech and speech to text.
- So far, this holds for UI texts, descriptions and documents. Identifiers in code stay, such as type names, port names and `f1-plugin.json`, since homes have saved data that uses them.
- The access levels of an agent keep the names Look and Make, since they are part of the released type `mcp-tools@1`. Other names need a new version of it. An object without contact is "Offline" everywhere, and not "Does not answer".
