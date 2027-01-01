# Spec: TeamSpeak 3

Whoever uses F1 can see how many people are on a TeamSpeak 3 server, who they are and where, and let a flow do something when somebody comes. The owner approved it in the chat, 2026-12-26.

[Design](../../docs/design/teamspeak.md) · [Research](../../docs/research/teamspeak.md)

## What it does

- The Explorer has the server and each of its channels, with how many people are there and their names.
- How many people there are is recorded, so that it can be seen when the server is used.
- "Came" and "Left" can start something in a flow, such as turning on a lamp.

## Decisions

By the owner, 2026-12-26:

- **The server has "People", "Guests", "Channels" and "Connected",** and a channel has "People" and "Guests".
- **Only the number of people is recorded.** Any other output can be recorded when somebody chooses so.
- **People are not objects at first.** Empty channels are included, and spacers are not.
- **A login for ServerQuery,** after a guest was refused everything on the server of the owner.

## Out of scope

Sending messages, moving or removing people, whether somebody talks or is away, and a look of its own in the Explorer or in a flow.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 The server and its channels](tickets/01-the-server-and-its-channels.md) | Done |
| [02 Who comes and goes](tickets/02-who-comes-and-goes.md) | Done |
| [03 Lost connections and wrong settings](tickets/03-lost-connections-and-wrong-settings.md) | Done |
| [04 On a real server](tickets/04-on-a-real-server.md) | Done |
| [05 A guide for plugin developers](tickets/05-a-guide-for-plugin-developers.md) | Done |
| [06 The server shuts F1 out](tickets/06-the-server-shuts-f1-out.md) | To be tried |
