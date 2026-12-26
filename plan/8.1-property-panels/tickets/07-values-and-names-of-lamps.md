# 07: Values and names from Home Assistant

**What to build:** what the owner found with a lamp in the Explorer, 2026-12-26. All of it is in the Home Assistant plugin, and the Explorer stays generic.

**Blocked by:** 06

- [x] The brightness of a lamp that is off is 0, so that its graph has no gap
- [x] The colour temperature and the colour of a lamp stay what they were last while Home Assistant does not say them, such as when it is off
- [x] A port has the name that Home Assistant gives the property, such as "Power-on level", and not a description of it
- [x] The description that was the name begins the help text, and the help text that was there follows
- [x] "Available" is no measurement, so a lamp with nothing else there has no heading for it
- [x] The Explorer and the flow editor know nothing about Home Assistant
