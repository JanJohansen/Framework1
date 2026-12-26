# 11: The address shows the same view

**What to build:** a rule for all of F1, decided by the owner 2026-12-26: as far as possible and practical, the address that the browser shows leads to the same view when it is copied and followed later. With it, the back button returns to the flow after a link in About has shown another one. A button for going back and a window with the other flow were considered, and are not made for now.

**Blocked by:** Nothing

- [x] The rule is in `AGENTS.md` and in the design of the main frame
- [x] A view can change its address without a new step in the history of the browser
- [x] The address of a flow has what is selected, the open tab of the panel, and which part of the drawing is seen
- [x] Following it, also in another window size, shows the same middle of the drawing at the same zoom
- [x] A link in About is a step, also to another place in the same flow, and the back button returns to the same node, tab and part of the drawing. Selecting, moving around and changing tab are no steps
- [x] `#/flow` alone becomes the address of the flow that it opened
- [x] The address of an object in the Explorer has its open tab
- [x] An address can be read by a person, without `%3A` for a colon
- [x] What an address does not have yet is listed under "Next" in the plan
