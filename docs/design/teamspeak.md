# TeamSpeak 3 plugin design

Agreed with the project owner in the chat, 2026-12-26. The facts are in the [research](../research/teamspeak.md).

The plugin shows a TeamSpeak 3 server: who is there, in which channel, and above all how many. It only reads.

## Objects

| Object | Outputs | Events |
| --- | --- | --- |
| The server, `teamspeak/server`, of the type `teamspeak.server@1` | "Connected", "People", "Guests", "Channels" | "Came", "Left" |
| Each channel, such as `teamspeak/channel/7`, of the type `teamspeak.channel@1` | "People", "Guests" | "Came", "Left" |

- **"People" is a number,** and "Guests" is a list of their names. "Channels" is a list of the names of the channels. A list is `list@1` with texts, which is a list in JSON, such as `["Anna", "Bo"]`.
- **"Connected" is whether the plugin has contact with the server.** While it has none, nobody knows who is there, so "People" and "Guests" have no value. "Channels" keeps what it was.
- **"Came" and "Left" carry the name of the person.** To the server, going from one channel to another is neither. To the channels, it is one of each.
- **The plugin tells nothing about what happened while it had no contact.** Those who are there when it connects have not just come.
- **People are not objects,** since they come and go.
- **An empty channel is an object too.** A spacer, which is only a line in the list of channels, is not.
- **The ID of a channel is that of TeamSpeak,** which it keeps when it gets another name. The tag `part-of` has the server, or the channel that it is inside. Whoever is in a channel inside another one counts only there.
- **Programs that are connected through ServerQuery are not people,** and are not shown.

## History

"People" suggests to be recorded, so it is for the server and each channel. Nothing else is, by the decision of the owner. An administrator can choose to record any other output, also "Guests" and the events: the clock beside it in the Explorer opens its history, where that is chosen.

## Connecting

- **The settings are configuration** of the object `teamspeak/connection`, which an administrator sets in [Admin](../architecture.md#configuration-of-a-plugin): `address`, `serverPort` (9987) and `queryPort` (10011), and `queryName` and `queryPassword`, which are a login for ServerQuery. The password is [secret](../decisions/0017-secrets-are-readable-in-the-database.md). Without a login, the plugin is a guest, which is enough on a server that allows guests to read it. Until there is an address, there is no server object. When something is changed, the plugin connects again at once, and nobody is said to have come or left because of it.
- **The plugin itself limits what it can do,** since the login may do much more. The code that sends commands has a fixed list of those that read.
- **The server tells when something happens,** and the plugin then reads the list again. It finds who came and who left by comparing the two, so that what it shows is always what the server says. It also reads the list every minute, since the server does not tell about everything, such as a new name.
- **It sends at most three commands a second,** since the server shuts out an address that asks too fast. Somebody who comes and goes again within a second may therefore not be seen.
- **When the connection is lost,** the plugin tries again after 1, 2 and 4 seconds and so on, up to once a minute. It is lost also when the server does not answer within 10 seconds.
- **When the server shuts F1 out,** with "client is flooding" or because the address is banned, the plugin waits for as long as the server says, and a minute when it does not say. It sends nothing meanwhile, since that can make it longer. Its output `error` has the text of the server.
- **A wrong login is not tried again,** since the server shuts out an address that fails too often. The plugin's own object says what is wrong, and the plugin tries again when the settings have been changed.
- **The connection is not encrypted,** so the login can be read by others on the same network. That is fine at home, and not across the internet.
