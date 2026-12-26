# TeamSpeak 3

What the plugin of part 8.6 can read from a TeamSpeak 3 server. Begun 2026-12-26 from the web, and not tried on a server yet. The official ServerQuery manual could not be opened, so what is below about events comes from [YaTQA](https://yat.qa/ressourcen/server-query-notify/), which is made by somebody else and is some years old.

## ServerQuery

ServerQuery is the text interface of the server for programs. The [default ports](https://support.teamspeak.com/hc/en-us/articles/360002712257-Which-ports-does-the-TeamSpeak-3-server-use) are 10011 without encryption, 10022 with SSH, and 10080 and 10443 for WebQuery over HTTP and HTTPS. People talk on 9987.

- **The server can tell what happens,** so the plugin does not have to keep asking: somebody comes, leaves or moves, and a channel is made, changed or removed.
- **One connection can follow only one channel, or all of them.** The subscription is lost when the connection logs in or chooses another server, and must then be made again.
- **It limits how fast one can ask.** An address can be excepted from that on the server.

## Not known yet

The trial answers these. It only reads.

| Question | Why |
| --- | --- |
| Can a connection without a login list the channels and the people, and follow what happens? | It decides whether a login is needed. The server has a group of rights for such guests, and its owner can change them |
| Does the password of the server matter for ServerQuery? | It would need a key of its own in `.env` |
| How fast may the plugin ask, and when is a quiet connection closed? | The plugin must stay below the first, and send something before the second |
