# Home 1

The words that only Home 1 has: the app that runs in the home of the owner. Everything else is in the [glossary of the framework](../../GLOSSARY.md), and a word is never in both.

**Home 1**:
The app itself. In code it is `home`, and where there is little room "H1".
_Avoid_: Framework1 or F1, which are what it is built on

**Room**:
Where in the home something is. It is a tag, `room`, and lists are grouped by it at first.
_Avoid_: Area, which is what Home Assistant calls it

**Main entity**:
The one light or switch in Home Assistant that a device is for. Its ports have the names that the shared types promise, such as `on`.
_Avoid_: Primary entity

**External agent**:
An AI program outside Home 1, such as Claude Code, that uses it through MCP. Each one has a key and is a client of its own.
_Avoid_: Bot, assistant, AI
