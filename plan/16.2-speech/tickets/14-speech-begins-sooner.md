# 14: Speech begins sooner

**What to build:** the first sound of a text comes as soon as it can. The owner agreed 2026-12-31, and has good experience with making the first sentence first, then a larger part, and then the rest. What was [measured](../../../docs/research/speech-models.md#the-first-sound) says how long the parts can be.

**Blocked by:** None

- [x] Pocket TTS sends the sound while it is made, as VoxCPM2 does already
- [x] A model that gives all of the sound at once gets the first sentence first, then about 4 sentences, and then ever longer parts
- [x] The next part is made while the one before it is heard, so that there is no pause between them
- [x] An answer of an agent is read aloud while the model still writes it, and not when all is written
- [x] What is short is said together with what is next to it
- [x] Interrupting an agent also stops what is read aloud, what is made and what waits
- [x] The owner has tried it, 2027-01-02

**As built:**

- **The second part is about 4 sentences** and not 5 to 10, as the owner suggested, since OmniVoice needs 6 s for 8 of them, and the first sentence lasts about 3 s.
- **It needs a voice.** Without one, VoxCPM2 and OmniVoice choose another voice each time, so all is then said at once. Pocket TTS always has the same.
- **What an agent writes was told too late:** the last words before a pause of the model were left out until more came. They are told now.
