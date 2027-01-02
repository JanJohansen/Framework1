# Spec: Docker

F1 runs in a container on the home server of the owner, where it starts by itself. It is built after [settings of plugins in the UI](../8.7-plugin-settings/spec.md), as the owner decided 2026-12-26.

[Docker design](../../docs/design/docker.md)

## Decisions

The owner decided these, 2026-12-26.

- **The server** is a Proxmox server with a virtual machine that runs Docker. The owner has a Docker Compose file for each container.
- **F1 provides a Compose file as an example,** and the owner adapts it. The image is made on the server, from the repo, and nothing is published.
- **Home Assistant and TeamSpeak are on the same server.** Their addresses must therefore be ones that can be reached from inside the container, and not `localhost`. That of TeamSpeak is not `localhost` today.
- **The data is a folder outside the container, and the backups stay in it,** in `backups`, as now. The owner takes care of copying them to somewhere else.
- **The time zone is `Europe/Copenhagen`,** as `TZ` in the Compose file. A container otherwise has UTC, which the nightly backup and the compacting by day would follow.
- **The names that F1 is opened by are a setting,** `F1_NAMES` in the Compose file, with a list such as `f1.home, f1.local`. A browser is let in only at a name that F1 knows, for [safety](../../docs/design/protocol.md#who-may-connect). Without the setting, only the IP address works, and the owner has not chosen any names for the server yet.
- **F1 is moved with a backup.** It is started empty on the server. The two parts are downloaded from the old one under Backup in Admin, and uploaded and put back on the new one. The settings of the plugins come along.

- **HTTPS and installing F1 as an app belong to this part,** decided 2026-12-27. Android installs a page as an app (PWA) only over HTTPS. The idea is a certificate from Let's Encrypt, which needs a name in a domain that the owner has. It can be proved with a record in the DNS of the domain, so F1 does not have to be reachable from the internet. The tablet of the owner is an Android, and may use a kiosk browser.

By the owner, 2026-12-27:

- **A new version is a new image, made on the server.** The owner makes the container from a Compose file. F1 should also say on the page when there is a new version on GitHub, and fetch it when an administrator asks. A second container, the updater, does it. It has the read-only key to GitHub and is the only one that may control Docker. F1 itself gets no access to Docker, since that is full control of the server.
- **F1 on the computer of the owner goes on after the move,** without its flows. It may still be connected to Home Assistant, but then only controls lamps that F1 on the server does not control. Nothing in F1 enforces that.
- **The domain is `johansenweb.dk`.** The owner controls its DNS, has a static IP address, and sets up the router, which is a UniFi gateway. There is no proxy on the server yet.
- **Caddy has a Compose file of its own,** since the owner may use it as a proxy for other things later.
- **HTTPS comes before the move,** with Caddy in a container, since a browser must be approved again at each new address. No port is opened to the internet.
- **The DNS of the domain is at one.com, and only fixed records are made there.** The usual proof for Let's Encrypt is a record that changes at each renewal, so it is at deSEC, which gets the name `home.johansenweb.dk`. F1 is at `f1.home.johansenweb.dk`, and other things can come beside it. The owner can create the fixed `NS` and `DS` records at one.com, and has an account at deSEC.
- **Agents go on using port 4101 directly, without HTTPS,** on the home network.

By the owner, 2026-12-28:

- **GitHub makes the image and publishes it,** and the server downloads it. This replaces that the image is made on the server and that nothing is published. No token for GitHub is needed.
- **The repo on GitHub is public.** The whole history was searched for passwords, tokens and keys before, and none were found.

## Out of scope

Opening F1 from outside the home, HTTPS for agents, and going back to the version before with a button.

## Tickets

| Ticket | Status |
| --- | --- |
| [01 Names that F1 is opened by](tickets/01-names-that-f1-is-opened-by.md) | Done |
| [02 F1 in a container](tickets/02-f1-in-a-container.md) | Built. To be seen when the server is restarted |
| [03 HTTPS](tickets/03-https.md) | Built. To be seen when the certificate is renewed |
| [04 Agents reach F1 on the server](tickets/04-agents-reach-f1.md) | Done |
| [05 A new version from the page](tickets/05-a-new-version-from-the-page.md) | Done |
| [06 F1 as an app](tickets/06-f1-as-an-app.md) | Done |
| [07 The move](tickets/07-the-move.md) | Done |
| [08 A full disk](tickets/08-a-full-disk.md) | Done |
| [09 F1 stops in time](tickets/09-f1-stops-in-time.md) | Built. The cause on the server is not known |
| [10 Only a version that can be downloaded](tickets/10-only-a-version-that-can-be-downloaded.md) | Built. To be seen with the next new version |
| [11 Notifications while the disk is full](tickets/11-notifications-while-the-disk-is-full.md) | Built. To be seen if the disk is full |
| [12 The command on the page](tickets/12-the-command-on-the-page.md) | Built. To be seen the next time a browser waits on the server |
