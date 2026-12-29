# 09: The log

Asked for by the owner, 2026-12-28, who approved the [design](../../../docs/design/node-ui.md#the-block-log) the same day.

**What to build:** a block "Log" that shows what a script writes, so that it can be read in the flow and on a dashboard.

**Blocked by:** Nothing

- [x] The output `log` of a script is linked to the block, which shows each line. Several scripts can write in the same one
- [x] The text is dense, so that there is room for many lines
- [x] New lines scroll the text up while the end is seen
- [x] Somebody who has scrolled up stays there when new lines come, sees how many there are, and gets back with a click
- [x] The wheel scrolls the lines, and with Ctrl it zooms the drawing
- [x] The text can be selected and copied
- [x] A button clears the log for everybody, and so does a call
- [x] F1 keeps the latest 1,000 lines, also while no page is open and when the flow is deployed again. The number is a setting
- [x] A setting decides how the time is written: not at all, as hours, minutes and seconds, also with milliseconds, or with the date, in local time or as ISO 8601 in UTC
- [x] What `setup` writes the first time that the flow is deployed is there too

**As built:** the name on a card of a dashboard does not lead to the flow, as it does for a slider, since the heading has the button "Clear". The setting for the time does not start the flow again, and that for the number of lines does.

**Corrected 2026-12-29:** the first small step of scrolling up was taken for being at the end, so a line that came at that moment could make the block stop following its end. A test that failed under load showed it.
