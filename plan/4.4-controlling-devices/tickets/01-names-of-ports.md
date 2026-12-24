# 01: Names of ports

**What to build:** Every port in the panel has a name that says what it is, and no two ports of a device have the same name.

**Blocked by:** None

- [x] The description of an output, input or call can have a `name`. F1 passes it on, and refuses two different ones for the same port
- [x] The Explorer shows it, and makes one from the ID only when there is none
- [x] The ports of an entity are named by Home Assistant's own name for the entity, or the one that the user gave it, without the name of the device: "Power-on level"
- [x] A switch that has a name is called that, such as "Kiosk lock", and the one that the device is for is called "On". When two entities still have the same name, the second gets a number: "Button 2"
