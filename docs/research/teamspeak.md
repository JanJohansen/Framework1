# TeamSpeak 3

What the plugin of part 8.6 can read from a TeamSpeak 3 server. From the web and a trial on the server of the owner, 2026-12-26, which only read. The official ServerQuery manual could not be opened, so what is below about events comes from [YaTQA](https://yat.qa/ressourcen/server-query-notify/), which is made by somebody else and is some years old.

## ServerQuery

ServerQuery is the text interface of the server for programs. The [default ports](https://support.teamspeak.com/hc/en-us/articles/360002712257-Which-ports-does-the-TeamSpeak-3-server-use) are 10011 without encryption, 10022 with SSH, and 10080 and 10443 for WebQuery over HTTP and HTTPS. People talk on 9987.

- **The server can tell what happens,** so the plugin does not have to keep asking: somebody comes, leaves or moves, and a channel is made, changed or removed.
- **One connection can follow only one channel, or all of them.** The subscription is lost when the connection logs in or chooses another server, and must then be made again.
- **It limits how fast one can ask.** An address can be excepted from that on the server.

## The trial

The server has version 3.13.8 and runs on Linux. The connection used port 10011.

- **A guest, which is a connection without a login, sees nothing useful as the server is set up now.** It can choose the server and see its own connection. Each of the others is refused with "insufficient client permissions": the facts of the server, the list of channels, the list of people, and following what happens.
- **The password of the server was not asked for.**
- **The name of a user in the TeamSpeak program is no login for ServerQuery.** The answer is "invalid loginname or password". A login for ServerQuery is made on its own, and gets its own password.
- **With such a login, everything can be read:** the facts of the server, the channels, the people, and following what happens. The owner chose this.
- **The plugin has shown the same as the server has,** 2026-12-26: one person and two channels, one of them empty. The program itself is in the list of people, with `client_type=1`.

A guest can be given the rights `b_virtualserver_info_view`, `b_virtualserver_channel_list`, `b_virtualserver_client_list` and `b_virtualserver_notify_register`, in the group "Guest Server Query". Anybody who can reach the port can then see who is there.

## Not known yet

| Question | Why |
| --- | --- |
| Does the server tell about everybody who comes, moves and leaves? | It accepted to do so, but nobody came during the trial. The plugin reads the list every minute anyway |
| How fast may the plugin ask, and when is a quiet connection closed? | The plugin sends at most three commands a second, and at least three a minute. The server refused it once with "client is flooding", 2027-01-01, one second after F1 started, when this connection had sent at most four commands. Two instances of F1 had been restarted at the same time, on computers with different IP addresses. Whether the server counts them together, and what its limit is, is not known. Users write in the [forum](https://community.teamspeak.com/t/serverquery-banned-for-flooding-how-to-connect-a-bot-without-flooding-524-client-is-flooding/45566) that it bans the address for up to ten minutes, and that an address in its `query_ip_allowlist.txt`, earlier `query_ip_whitelist.txt`, is excepted |
