# 09: Names and texts that help

**What to build:** Whoever points at a setting of a lamp or another device reads what it does in the home, and not "Changes what it is set to".

**Blocked by:** None. The names and texts of what a [shared type](12-types-that-say-what-a-device-is.md) describes come with 12

Home Assistant has a name for each setting, but no explanation. The plugin therefore gives every number and choice the same text, and every switch "Turns the switch on or off". The plugin gets a list of its own for the settings that are known.

- [ ] The common settings of lamps have a name and a text that say what they do: on level, power-on level, power-on behaviour, power-on colour temperature, and the transition times
- [ ] The settings of all other devices in the owner's home are gone through in the same way. There are about 80 different ones in all. Their names are only read from Home Assistant, and what is saved in the repo is what the integrations call them, never the owner's own names
- [ ] The output for firmware is called "Update available". A device with several has the name in front, such as "Zigbee firmware update available"
- [ ] A setting that is not in the list has a text that says honestly what is known, instead of one that explains nothing
- [ ] A switch that is a setting, such as "Child lock", says what it does, and not that it turns a switch on or off
- [ ] A sensor without a text of its own no longer says "The state that Home Assistant reports" when more is known, such as whether a door is open
- [ ] A name that the user has given in Home Assistant counts before the one in the list
- [ ] No text claims more than is known. What a setting does is looked up, and not guessed from its name

## Two settings that are easily confused

The same lamp has both, so they need names that tell them apart. The suggested ones are in the table.

| Home Assistant's name | Suggested name | What it does |
| --- | --- | --- |
| On level | Brightness when turned on | The brightness that the lamp takes each time it is turned on, such as from F1. Without a value, it takes the one it had last |
| Power-on level | Brightness when power returns | The brightness that the lamp takes when it gets power again, such as after a power cut or from a switch on the wall. It is seen only if the power-on behaviour turns the lamp on |

The owner described the second one when asking for a better text for the first. The first is confirmed by descriptions of the Matter attribute `OnLevel`. For the second, `StartUpCurrentLevel`, how it works together with the power-on behaviour is still to be looked up in the Matter specification.
