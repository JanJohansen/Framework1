# 02: The browser is an audio device

**What to build:** the plugin `audio` has the type `audio.browser@1`, and every browser is an instance of it. Everything that worked with `speech.browser@1` still works.

**Blocked by:** 01

- [x] The plugin `audio` is approved in Home 1 and Agents 1, and `@f1/audio-sdk` has what other plugins need to record and play
- [x] The inputs are `audio`, `announcement` and `alarm`, each with several senders, and the outputs are as before
- [x] Stereo is played in stereo
- [x] A page without HTTPS has an instance that only plays
- [x] Flows that are deployed, and drafts, have their links to `speaker` moved to `announcement` once, and it is tested with a saved flow from before
- [x] The block "This browser" in the flow editor comes from `audio`, and `speech.browser@1` is gone
- [x] The button at the top of the page and the one at an agent say "Push to talk"
