# Spec: Docker

F1 runs in a container on the home server of the owner, where it starts by itself. It is built after [settings of plugins in the UI](../8.7-plugin-settings/spec.md), as the owner decided 2026-12-26.

## Decisions

The owner decided these, 2026-12-26.

- **The server** is a Proxmox server with a virtual machine that runs Docker. The owner has a Docker Compose file for each container.
- **F1 provides a Compose file as an example,** and the owner adapts it. The image is made on the server, from the repo, and nothing is published.
- **Home Assistant and TeamSpeak are on the same server.** Their addresses must therefore be ones that can be reached from inside the container, and not `localhost`. That of TeamSpeak is not `localhost` today.
- **The data is a folder outside the container, and the backups stay in it,** in `backups`, as now. The owner takes care of copying them to somewhere else.
- **The time zone is `Europe/Copenhagen`,** as `TZ` in the Compose file. A container otherwise has UTC, which the nightly backup and the compacting by day would follow.
- **The names that F1 is opened by are a setting,** `F1_NAMES` in the Compose file, with a list such as `f1.home, f1.local`. A browser is let in only at a name that F1 knows, for [safety](../../docs/design/protocol.md#who-may-connect). Without the setting, only the IP address works, and the owner has not chosen any names for the server yet.
- **F1 is moved with a backup.** It is started empty on the server. The two parts are downloaded from the old one under Backup in Admin, and uploaded and put back on the new one. The settings of the plugins come along.

- **HTTPS and installing F1 as an app belong to this part,** decided 2026-12-27. Android installs a page as an app (PWA) only over HTTPS. The idea is a certificate from Let's Encrypt, which needs a name in a domain that the owner has. It can be proved with a record in the DNS of the domain, so F1 does not have to be reachable from the internet. The tablet of the owner is an Android, and may use a kiosk browser. Not decided: which domain, and what gets and renews the certificate, such as a proxy in a container.

## Tickets

The rest is not divided into tickets yet.

| Ticket | Status |
| --- | --- |
| [01 Names that F1 is opened by](tickets/01-names-that-f1-is-opened-by.md) | Done |
