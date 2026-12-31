# 04: Priorities

**What to build:** an announcement is heard over music, and an alarm over everything, in the same browser.

**Blocked by:** 02

- [x] `announcement` lowers `audio` while something is played on it, and the volume returns afterwards
- [x] `alarm` mutes `audio` and `announcement` completely
- [x] A second announcement waits for the first, and a second alarm for the first. Both follow the rule for [buffering](../../../docs/design/talking.md#streams-with-the-same-priority)
- [x] The latest `audio` replaces the one before it
- [x] Read aloud at an agent is played as an `announcement`, so an alarm mutes it too
- [x] What a silent page has missed is not played later, when somebody clicks on it
