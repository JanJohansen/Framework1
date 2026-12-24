# 09: Names and texts that help

**What to build:** Whoever points at a setting of a lamp or another device reads what it does in the home, and not "Changes what it is set to".

**Blocked by:** None. The names and texts of what a [shared type](12-types-that-say-what-a-device-is.md) describes come with 12

Home Assistant has a name for each setting, but no explanation. The plugin therefore gives every number and choice the same text, and every switch "Turns the switch on or off". The plugin gets a list of its own for the settings that are known.

- [x] The common settings of lamps have a name and a text that say what they do: on level, power-on level, power-on behaviour, power-on colour temperature, and the transition times
- [x] The settings of all other devices in the owner's home are gone through in the same way. There are about 80 different ones in all. Their names are only read from Home Assistant, and what is saved in the repo is what the integrations call them, never the owner's own names
- [x] The output for firmware is called "Update available". A device with several has the name in front, such as "Zigbee firmware update available"
- [x] A setting that is not in the list has a text that says honestly what is known, instead of one that explains nothing
- [x] A switch that is a setting, such as "Child lock", says what it does, and not that it turns a switch on or off
- [x] A sensor without a text of its own no longer says "The state that Home Assistant reports" when more is known, such as whether a door is open
- [x] A name that the user has given in Home Assistant counts before the one in the list
- [x] No text claims more than is known. What a setting does is looked up, and not guessed from its name

## Two settings that are easily confused

The same lamp has both, so they need names that tell them apart. The suggested ones are in the table.

| Home Assistant's name | Suggested name | What it does |
| --- | --- | --- |
| On level | Brightness when turned on | The brightness that the lamp takes each time it is turned on, such as from F1. Without a value, it takes the one it had last |
| Power-on level | Brightness when power returns | The brightness that the lamp takes when it gets power again, such as after a power cut or from a switch on the wall. It is seen only if the power-on behaviour turns the lamp on |

The owner described the second one when asking for a better text for the first. Both are confirmed by the Matter specification. `StartUpCurrentLevel` only sets the level, and `StartUpOnOff`, the power-on behaviour, decides whether the lamp also turns on.

**As built:**

- Both go from 1 to 254, and 255 means that the lamp takes the brightness it had last. That is how Home Assistant has them, and the text says so. Showing them in percent is put off, since a value of 255 has no place there.
- The power-on behaviour is called "On or off when power returns", and the transition times are "Fade time", "Fade-in time" and "Fade-out time".
- About 20 of the readings in the home have no text, because nothing was found that says what they mean, such as "Restart reason" from Tasmota. They say that they are not explained. So do the switch "Led indication" and the choice "Cleaning mode".
- "Energy the device has used" is now "Energy measured", since the same kind of sensor is used for solar panels.
