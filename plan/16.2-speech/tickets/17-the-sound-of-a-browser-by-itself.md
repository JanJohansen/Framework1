# 17: The sound of a browser, without asking

**What to build:** a browser can be used as a speaker and a microphone at once. Nobody has to turn it on in F1 first.

**Blocked by:** 07

**From the owner, 2026-12-31:** users are not asked separately. The speaker can just be used, and for the microphone, the browser itself asks. It is to be as seamless as possible.

- [x] The switch "Use this browser as a microphone and a speaker" is gone, and flows can use every browser that has the page open with HTTPS
- [x] The browser asks for the microphone the first time that the button for talking is held, and not before
- [x] It still listens only while the button is held
- [x] The button at the top of the page is there only when a flow uses the microphone of this browser, so that others are not disturbed by it
