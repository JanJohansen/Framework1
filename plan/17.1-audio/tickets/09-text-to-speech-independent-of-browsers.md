# 09: Text to speech independent of browsers

**What to build:** how an agent sounds is configured in F1, and is the same in every browser.

**Blocked by:** 03

- [x] An agent can refer to an instance of `speech.text-to-speech@1`, whose model, voice, style and language are used by Read aloud
- [x] `speech/settings` has a default for agents without one
- [x] A browser saves only whether Read aloud is on
- [x] The choice of model and voice under "This browser" on the page Speech is gone
