# Spec: controlling devices

A device from Home Assistant can be used from its panel in the Explorer: everything that can be set is an input with a name that says what it is, and its control shows how the device is now. It comes from what the owner found when trying 4.3, 2026-12-24.

[Home Assistant design](../../docs/design/home-assistant.md) · [Explorer design](../../docs/design/explorer.md#the-selected-object) · [Glossary](../../GLOSSARY.md)

## What it does

- A port has a **name** of its own, such as "Power-on level", and not one made from an ID.
- The control of an input **shows how the device is**, until somebody asks for something else.
- **More can be set:** colour temperature, colour, switches and wall plugs, and the settings of a device, such as its power-on behaviour. Settings come after what the device is for.
- **A button is a call,** such as "Identify". Those that restart something are left out.
- **What belongs to another device leads to it,** such as the four outlets of a power strip.

## Decisions

By the owner, 2026-12-24:

- Colour temperature, colour, numbers, choices and buttons can be used, but not the buttons that restart something.
- Wall plugs can be switched. That one of them can turn off the freezer is accepted for now. Who may do what is [decided later](../questions.md#to-decide).
- Settings are inputs like the others, only less important. They have no group of their own.
- Booleans stay `true` and `false`, so that ports can be linked in a flow.

Facts from the owner's home, read on 2026-12-24:

- Home Assistant has a good name for every setting, such as "Power-on color temperature". Only the ID can be old, and still have the first name of the lamp.
- Each outlet of a power strip is a device of its own, connected through the strip (`via_device_id`). F1 did not show that.
- A tablet has five switches, and a doorbell nine. All of them were called "On" in the panel.
- Most of the buttons identify a device or restart one. The rest do something on it, such as starting a robot vacuum cleaner.

## Out of scope

- Covers, locks, climate, media players and the other domains. Their states are still outputs.
- Protection against setting something by mistake.

## Tickets

| Ticket | Status |
| --- | --- |
| 01 [Names of ports](tickets/01-names-of-ports.md) | Done |
| 02 [A control shows how it is](tickets/02-a-control-shows-how-it-is.md) | Done |
| 03 [More that can be set](tickets/03-more-that-can-be-set.md) | Done |
| 04 [Buttons are calls](tickets/04-buttons-are-calls.md) | Done |
| 05 [Devices that are connected through another](tickets/05-connected-through-another.md) | Done |
| 06 [One command for a lamp](tickets/06-one-command-for-a-lamp.md) | Done |
